import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  addVercelEnvVar,
  createVercelProject,
  readVercelDeployment,
} from './VercelService'

const mockEnv = vi.hoisted(() => ({
  VERCEL_TOKEN: 'test-vercel-token' as string | undefined,
  GITHUB_ORG: 'test-org',
}))

vi.mock('@/libs/Env', () => ({ Env: mockEnv }))

const mockFetch = vi.fn()
globalThis.fetch = mockFetch

describe('VercelService', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('createVercelProject', () => {
    it('should create a Vercel project and return the staging URL without triggering deployment', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: vi.fn().mockResolvedValue({ name: 'my-project' }),
      })

      const result = await createVercelProject('my-project')

      expect(result).toBe('https://my-project.vercel.app')
      expect(mockFetch).toHaveBeenCalledTimes(1)
      expect(mockFetch).toHaveBeenCalledWith(
        'https://api.vercel.com/v10/projects',
        expect.objectContaining({ method: 'POST' })
      )
    })

    it('should use the returned project name for the staging URL', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: vi.fn().mockResolvedValue({ name: 'my-project-1' }),
      })

      const result = await createVercelProject('my-project')

      expect(result).toBe('https://my-project-1.vercel.app')
    })

    it('should throw VERCEL_NOT_CONFIGURED when VERCEL_TOKEN is missing', async () => {
      mockEnv.VERCEL_TOKEN = undefined

      await expect(createVercelProject('my-project')).rejects.toMatchObject({
        extensions: { code: 'VERCEL_NOT_CONFIGURED' },
      })

      mockEnv.VERCEL_TOKEN = 'test-vercel-token'
    })

    it('should throw VERCEL_PROJECT_CREATION_FAILED on API error', async () => {
      mockFetch.mockResolvedValue({
        ok: false,
        status: 422,
        text: vi.fn().mockResolvedValue('{"error":{"message":"Name already taken"}}'),
      })

      await expect(createVercelProject('my-project')).rejects.toMatchObject({
        extensions: { code: 'VERCEL_PROJECT_CREATION_FAILED' },
      })
    })

    it('should include the GitHub repo link in the project creation body', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: vi.fn().mockResolvedValue({ name: 'my-project' }),
      })

      await createVercelProject('my-project')

      const body = JSON.parse(mockFetch.mock.calls[0]![1].body)

      expect(body.gitRepository).toEqual({
        type: 'github',
        repo: expect.stringContaining('my-project'),
      })
      expect(body.framework).toBe('nextjs')
    })
  })

  describe('addVercelEnvVar', () => {
    it('should add an env var to a Vercel project with all targets by default', async () => {
      mockFetch.mockResolvedValueOnce({ ok: true })

      await addVercelEnvVar('my-project', 'DATABASE_URL', 'postgresql://...')

      expect(mockFetch).toHaveBeenCalledWith(
        'https://api.vercel.com/v10/projects/my-project/env',
        expect.objectContaining({ method: 'POST' })
      )

      const body = JSON.parse(mockFetch.mock.calls[0]![1].body)

      expect(body).toEqual({
        key: 'DATABASE_URL',
        value: 'postgresql://...',
        type: 'encrypted',
        target: ['production', 'preview', 'development'],
      })
    })

    it('should support custom targets', async () => {
      mockFetch.mockResolvedValueOnce({ ok: true })

      await addVercelEnvVar('my-project', 'SOME_KEY', 'value', ['production'])

      const body = JSON.parse(mockFetch.mock.calls[0]![1].body)

      expect(body.target).toEqual(['production'])
    })

    it('should throw VERCEL_NOT_CONFIGURED when VERCEL_TOKEN is missing', async () => {
      mockEnv.VERCEL_TOKEN = undefined

      await expect(
        addVercelEnvVar('my-project', 'DATABASE_URL', 'value')
      ).rejects.toMatchObject({
        extensions: { code: 'VERCEL_NOT_CONFIGURED' },
      })

      mockEnv.VERCEL_TOKEN = 'test-vercel-token'
    })

    it('should throw VERCEL_ENV_VAR_FAILED on API error', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 400,
        text: vi.fn().mockResolvedValue('Bad request'),
      })

      await expect(
        addVercelEnvVar('my-project', 'DATABASE_URL', 'value')
      ).rejects.toMatchObject({
        extensions: { code: 'VERCEL_ENV_VAR_FAILED' },
      })
    })
  })

  describe('readVercelDeployment', () => {
    const sha = 'a'.repeat(40)
    const deployment = (overrides: Record<string, unknown> = {}) => ({
      url: 'client-site-abc.vercel.app',
      readyState: 'READY',
      target: null,
      meta: {
        githubCommitSha: sha,
        githubCommitOrg: 'Test-Org',
        githubCommitRepo: 'client-site',
      },
      ...overrides,
    })
    const mockDeployments = (...deployments: unknown[]): void => {
      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify({ deployments }))
      )
    }

    it('should return the preview URL and production state', async () => {
      mockDeployments(
        deployment(),
        deployment({ target: 'production', readyState: 'ERROR' })
      )

      await expect(readVercelDeployment('client-site', sha)).resolves.toEqual({
        previewUrl: 'https://client-site-abc.vercel.app',
        production: 'failure',
      })
      expect(mockFetch.mock.calls[0]![0]).toBe(
        `https://api.vercel.com/v7/deployments?sha=${sha}&limit=100`
      )
    })

    it('should ignore deployments of other commits and repos', async () => {
      const { meta } = deployment()
      mockDeployments(
        deployment({ meta: { ...meta, githubCommitSha: 'other' } }),
        deployment({ meta: { ...meta, githubCommitRepo: 'other' } }),
        deployment({ meta: undefined })
      )

      await expect(readVercelDeployment('client-site', sha)).resolves.toEqual({
        previewUrl: null,
        production: 'none',
      })
    })

    it('should wait for a build and for a staged production deployment', async () => {
      mockDeployments(
        deployment({ readyState: 'BUILDING' }),
        deployment({ target: 'production', readySubstate: 'STAGED' })
      )

      await expect(readVercelDeployment('client-site', sha)).resolves.toEqual({
        previewUrl: null,
        production: 'pending',
      })
    })

    const production = (overrides: Record<string, unknown> = {}) =>
      deployment({
        target: 'production',
        projectId: 'prj_site',
        created: 100,
        ...overrides,
      })

    it('should read only the project named after the repo', async () => {
      mockDeployments(
        production({ name: 'other', projectId: 'a', readyState: 'ERROR' }),
        production({ name: 'client-site' })
      )

      await expect(
        readVercelDeployment('client-site', sha)
      ).resolves.toMatchObject({ production: 'success' })
    })

    it.each([
      ['ERROR', 'failure'],
      ['BUILDING', 'pending'],
    ])(
      'should count a %s of any project when none is named after the repo',
      async (readyState, state) => {
        mockDeployments(
          production({ name: 'web', projectId: 'a' }),
          production({ name: 'docs', projectId: 'b', readyState })
        )

        await expect(
          readVercelDeployment('client-site', sha)
        ).resolves.toMatchObject({ production: state })
      }
    )

    it.each([
      ['READY', 'success'],
      ['BUILDING', 'pending'],
      ['ERROR', 'failure'],
      ['CANCELED', 'failure'],
    ])(
      'should judge a cancelled build by a newer one in %s',
      async (readyState, state) => {
        mockDeployments(production({ readyState: 'CANCELED' }))
        mockDeployments(production({ created: 200, readyState }))

        await expect(
          readVercelDeployment('client-site', sha)
        ).resolves.toMatchObject({ production: state })
        expect(mockFetch.mock.calls[1]![0]).toBe(
          'https://api.vercel.com/v7/deployments?projectId=prj_site&target=production&since=100&limit=100'
        )
      }
    )

    it('should fail a cancelled build with nothing newer', async () => {
      mockDeployments(production({ readyState: 'CANCELED' }))
      mockDeployments(production({ readyState: 'CANCELED' }))

      await expect(
        readVercelDeployment('client-site', sha)
      ).resolves.toMatchObject({ production: 'failure' })
    })

    it('should throw VERCEL_DEPLOYMENT_LOOKUP_FAILED on API error', async () => {
      mockFetch.mockResolvedValueOnce(new Response('no', { status: 403 }))

      await expect(
        readVercelDeployment('client-site', sha)
      ).rejects.toMatchObject({
        extensions: { code: 'VERCEL_DEPLOYMENT_LOOKUP_FAILED' },
      })
    })

    it('should throw VERCEL_NOT_CONFIGURED when VERCEL_TOKEN is missing', async () => {
      mockEnv.VERCEL_TOKEN = undefined

      await expect(
        readVercelDeployment('client-site', sha)
      ).rejects.toMatchObject({
        extensions: { code: 'VERCEL_NOT_CONFIGURED' },
      })

      mockEnv.VERCEL_TOKEN = 'test-vercel-token'
    })
  })
})
