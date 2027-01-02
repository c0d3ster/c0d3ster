import { Buffer } from 'node:buffer'
import { createVerify, generateKeyPairSync } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { db } from '@/libs/DB'
import { logger } from '@/libs/Logger'

import {
  bootstrapRepo,
  closePullRequest,
  contentCommitMessage,
  createContentBranch,
  createRepoFromTemplate,
  deleteContentBranch,
  fetchRepoFiles,
  listRepoFiles,
  mergePullRequest,
  openPullRequest,
  readCommitChecks,
  readCommitDeployment,
  readDefaultBranchHead,
  readMergedSha,
} from './GitHubService'

const mockEnv = vi.hoisted(() => ({
  GITHUB_TOKEN: 'test-github-token' as string | undefined,
  GITHUB_APP_ID: '12345' as string | undefined,
  GITHUB_APP_PRIVATE_KEY: undefined as string | undefined,
  GITHUB_ORG: 'test-org',
  GITHUB_TEMPLATE_REPO: 'test-template',
  VERCEL_TOKEN: 'test-vercel-token' as string | undefined,
}))

vi.mock('@/libs/Env', () => ({ Env: mockEnv }))

const mockFetch = vi.fn()
globalThis.fetch = mockFetch

const mockRepo = {
  html_url: 'https://github.com/c0d3ster/my-project',
  name: 'my-project',
  ssh_url: 'git@github.com:c0d3ster/my-project.git',
  clone_url: 'https://github.com/c0d3ster/my-project.git',
}

describe('GitHubService', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('createRepoFromTemplate', () => {
    it('should create a repo and return the repo data', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: vi.fn().mockResolvedValue(mockRepo),
      })

      const result = await createRepoFromTemplate(
        'my-project',
        'A test project'
      )

      expect(result).toEqual(mockRepo)
    })

    it('should POST to the correct GitHub generate endpoint', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: vi.fn().mockResolvedValue(mockRepo),
      })

      await createRepoFromTemplate('my-project')

      const [url, options] = mockFetch.mock.calls[0]!

      expect(url).toContain('/generate')
      expect(options.method).toBe('POST')
      expect(options.headers.Authorization).toMatch(/^Bearer /)
      expect(options.headers.Accept).toBe('application/vnd.github+json')
    })

    it('should include correct body fields', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: vi.fn().mockResolvedValue(mockRepo),
      })

      await createRepoFromTemplate('my-project', 'Custom description')

      const body = JSON.parse(mockFetch.mock.calls[0]![1].body)

      expect(body.name).toBe('my-project')
      expect(body.private).toBe(true)
      expect(body.description).toBe('Custom description')
      expect(body.include_all_branches).toBe(false)
    })

    it('should use a default description when none is provided', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: vi.fn().mockResolvedValue(mockRepo),
      })

      await createRepoFromTemplate('my-project')

      const body = JSON.parse(mockFetch.mock.calls[0]![1].body)

      expect(body.description).toContain('my-project')
    })

    it('should throw GITHUB_NOT_CONFIGURED when GITHUB_TOKEN is missing', async () => {
      mockEnv.GITHUB_TOKEN = undefined

      await expect(createRepoFromTemplate('my-project')).rejects.toMatchObject({
        extensions: { code: 'GITHUB_NOT_CONFIGURED' },
      })

      mockEnv.GITHUB_TOKEN = 'test-github-token'
    })

    it('should throw GITHUB_REPO_CREATION_FAILED on API error', async () => {
      mockFetch.mockResolvedValue({
        ok: false,
        status: 422,
        text: vi
          .fn()
          .mockResolvedValue('{"message":"Repository already exists"}'),
      })

      await expect(createRepoFromTemplate('my-project')).rejects.toMatchObject({
        extensions: { code: 'GITHUB_REPO_CREATION_FAILED' },
      })

      expect(vi.mocked(logger.error)).toHaveBeenCalledWith(
        'GitHub repo creation failed',
        expect.objectContaining({ status: 422 })
      )
    })
  })

  describe('bootstrapRepo', () => {
    const { publicKey, privateKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    })
    const secretKey = {
      key_id: 'key-1',
      key: 'EXZEoZj8dYa2fvhH/Hq0HtRrBvvg4ukzOwFy8fiBm3k=',
    }
    const okResponse = (body: unknown = {}) => ({
      ok: true,
      json: vi.fn().mockResolvedValue(body),
    })
    const repoUrl = 'https://api.github.com/repos/test-org/my-project'

    // Installation lookup, installation token, secret key, secret, dispatch
    const mockHappyPath = () =>
      mockFetch
        .mockResolvedValueOnce(okResponse({ id: 42 }))
        .mockResolvedValueOnce(okResponse({ token: 'ghs_app_token' }))
        .mockResolvedValueOnce(okResponse(secretKey))
        .mockResolvedValueOnce(okResponse())
        .mockResolvedValueOnce(okResponse())

    beforeEach(() => {
      vi.useFakeTimers()
      mockFetch.mockReset()
      mockEnv.GITHUB_APP_ID = '12345'
      mockEnv.GITHUB_APP_PRIVATE_KEY = privateKey
    })

    afterEach(() => {
      vi.useRealTimers()
    })

    const run = async (features: string[] = ['database', 'auth']) => {
      const promise = bootstrapRepo('my-project', features)
      // Attach the handler before timers advance so a rejection is never unhandled
      const settled = promise.then(
        () => undefined,
        (error: unknown) => error
      )
      await vi.advanceTimersByTimeAsync(60_000)
      return { promise, settled }
    }

    it('should mint a repo-scoped app token, store it as the secret, then dispatch without waiting', async () => {
      mockHappyPath()

      const { promise } = await run()

      await expect(promise).resolves.toBeUndefined()
      expect(mockFetch).toHaveBeenCalledTimes(5)

      const [installationUrl, installationOptions] = mockFetch.mock.calls[0]!
      const [tokenUrl, tokenOptions] = mockFetch.mock.calls[1]!
      const [keyUrl, keyOptions] = mockFetch.mock.calls[2]!
      const [secretUrl, secretOptions] = mockFetch.mock.calls[3]!
      const [dispatchUrl, dispatchOptions] = mockFetch.mock.calls[4]!

      expect(installationUrl).toBe(`${repoUrl}/installation`)
      expect(tokenUrl).toBe(
        'https://api.github.com/app/installations/42/access_tokens'
      )
      expect(tokenOptions.method).toBe('POST')
      expect(JSON.parse(tokenOptions.body)).toEqual({
        repositories: ['my-project'],
        permissions: {
          contents: 'write',
          pull_requests: 'write',
          workflows: 'write',
        },
      })

      // The App requests are authenticated with a JWT signed by the App's key
      const jwt: string = installationOptions.headers.Authorization.replace(
        'Bearer ',
        ''
      )
      const [header, payload, signature] = jwt.split('.') as [
        string,
        string,
        string,
      ]

      expect(JSON.parse(Buffer.from(header, 'base64url').toString())).toEqual({
        alg: 'RS256',
        typ: 'JWT',
      })
      expect(
        JSON.parse(Buffer.from(payload, 'base64url').toString())
      ).toMatchObject({ iss: '12345' })
      expect(
        createVerify('RSA-SHA256')
          .update(`${header}.${payload}`)
          .verify(publicKey, Buffer.from(signature, 'base64url'))
      ).toBe(true)

      // The server's own PAT is used for the repo itself, never stored in it
      expect(keyUrl).toBe(`${repoUrl}/actions/secrets/public-key`)
      expect(keyOptions.headers.Authorization).toBe('Bearer test-github-token')
      expect(secretUrl).toBe(`${repoUrl}/actions/secrets/BOOTSTRAP_TOKEN`)
      expect(secretOptions.method).toBe('PUT')

      const secretBody = JSON.parse(secretOptions.body)

      expect(secretBody.key_id).toBe('key-1')
      expect(secretBody.encrypted_value).not.toContain('test-github-token')
      expect(secretBody.encrypted_value).not.toContain('ghs_app_token')

      expect(dispatchUrl).toBe(
        `${repoUrl}/actions/workflows/bootstrap.yml/dispatches`
      )
      expect(dispatchOptions.method).toBe('POST')
      expect(JSON.parse(dispatchOptions.body)).toEqual({
        ref: 'main',
        inputs: { features: 'database,auth' },
      })
    })

    it('should accept a private key stored on one line with escaped newlines', async () => {
      mockEnv.GITHUB_APP_PRIVATE_KEY = privateKey.replace(/\n/g, '\\n')
      mockHappyPath()

      const { promise } = await run()

      await expect(promise).resolves.toBeUndefined()
    })

    it('should send an empty features input when none are selected', async () => {
      mockHappyPath()

      const { promise } = await run([])

      await promise

      expect(JSON.parse(mockFetch.mock.calls[4]![1].body).inputs).toEqual({
        features: '',
      })
    })

    it('should retry while the new repo is not reachable yet', async () => {
      mockFetch
        .mockResolvedValueOnce({ ok: false, status: 404 })
        .mockResolvedValueOnce(okResponse({ id: 42 }))
        .mockResolvedValueOnce(okResponse({ token: 'ghs_app_token' }))
        .mockResolvedValueOnce(okResponse(secretKey))
        .mockResolvedValueOnce(okResponse())
        .mockResolvedValueOnce({ ok: false, status: 404 })
        .mockResolvedValueOnce(okResponse())

      const { promise } = await run()

      await expect(promise).resolves.toBeUndefined()
      expect(mockFetch).toHaveBeenCalledTimes(7)
    })

    it('should throw GITHUB_BOOTSTRAP_FAILED when a request is rejected', async () => {
      mockFetch.mockResolvedValue({
        ok: false,
        status: 403,
        text: vi.fn().mockResolvedValue('{"message":"forbidden"}'),
      })

      const { settled } = await run()

      await expect(settled).resolves.toMatchObject({
        extensions: { code: 'GITHUB_BOOTSTRAP_FAILED' },
      })
      expect(mockFetch).toHaveBeenCalledTimes(1)
    })

    it('should give up with GITHUB_BOOTSTRAP_FAILED when the repo never becomes reachable', async () => {
      mockFetch.mockResolvedValue({
        ok: false,
        status: 404,
        text: vi.fn().mockResolvedValue('Not Found'),
      })

      const { settled } = await run()

      await expect(settled).resolves.toMatchObject({
        extensions: { code: 'GITHUB_BOOTSTRAP_FAILED' },
      })
      expect(mockFetch).toHaveBeenCalledTimes(6)
    })

    it('should throw GITHUB_NOT_CONFIGURED without touching GitHub when the App is not configured', async () => {
      mockEnv.GITHUB_APP_PRIVATE_KEY = undefined

      await expect(bootstrapRepo('my-project', [])).rejects.toMatchObject({
        extensions: { code: 'GITHUB_NOT_CONFIGURED' },
      })
      expect(mockFetch).not.toHaveBeenCalled()
    })

    it('should throw GITHUB_NOT_CONFIGURED when GITHUB_TOKEN is missing', async () => {
      mockEnv.GITHUB_TOKEN = undefined

      await expect(bootstrapRepo('my-project', [])).rejects.toMatchObject({
        extensions: { code: 'GITHUB_NOT_CONFIGURED' },
      })

      mockEnv.GITHUB_TOKEN = 'test-github-token'
    })
  })
})

// Client repo calls go through a router, so a test fails on any request it did not expect
describe('GitHubService client repos', () => {
  const projectId = 'project-1'
  const clientUrl = 'https://github.com/test-org/client-site'
  const api = 'https://api.github.com/repos/test-org/client-site'
  const headSha = 'a'.repeat(40)

  const json = (body: unknown, status = 200): Response =>
    new Response(JSON.stringify(body), { status })

  const mockRepositoryUrl = (repositoryUrl: string | null | undefined): void => {
    const rows = repositoryUrl === undefined ? [] : [{ repositoryUrl }]
    vi.mocked(db.select).mockReturnValue({
      from: vi.fn().mockReturnValue({ where: vi.fn().mockResolvedValue(rows) }),
    } as any)
  }

  const mockRoutes = (routes: Record<string, () => Response>): void => {
    mockFetch.mockImplementation(async (url: string, init: RequestInit) => {
      const key = `${init?.method ?? 'GET'} ${url.replace(api, '')}`
      const route = routes[key]
      if (!route) throw new Error(`Unexpected request: ${key}`)
      return route()
    })
  }

  const requests = (): string[] =>
    mockFetch.mock.calls.map(
      ([url, init]) => `${init?.method ?? 'GET'} ${url.replace(api, '')}`
    )

  const sentBody = (request: string): unknown =>
    JSON.parse(mockFetch.mock.calls[requests().indexOf(request)]![1].body)

  beforeEach(() => {
    vi.clearAllMocks()
    mockFetch.mockReset()
    mockEnv.VERCEL_TOKEN = 'test-vercel-token'
    mockRepositoryUrl(clientUrl)
  })

  describe('repo guard', () => {
    const calls: [string, () => Promise<unknown>][] = [
      ['readDefaultBranchHead', () => readDefaultBranchHead(projectId)],
      ['listRepoFiles', () => listRepoFiles(projectId, headSha, ['src'])],
      [
        'fetchRepoFiles',
        () => fetchRepoFiles(projectId, [{ path: 'a', sha: 'b' }]),
      ],
      [
        'createContentBranch',
        () =>
          createContentBranch(projectId, {
            branch: 'edit',
            baseSha: headSha,
            files: [{ path: 'a', content: 'b' }],
          }),
      ],
      [
        'openPullRequest',
        () =>
          openPullRequest(projectId, {
            branch: 'edit',
            base: 'main',
            title: 't',
            body: 'b',
          }),
      ],
      ['readCommitChecks', () => readCommitChecks(projectId, headSha)],
      ['mergePullRequest', () => mergePullRequest(projectId, 1, headSha)],
      ['closePullRequest', () => closePullRequest(projectId, 1)],
      ['readCommitDeployment', () => readCommitDeployment(projectId, headSha)],
    ]

    it.each(calls)('should refuse in %s without a fetch', async (_, call) => {
      mockRepositoryUrl('https://github.com/someone-else/client-site')

      await expect(call()).rejects.toMatchObject({
        extensions: { code: 'GITHUB_REPO_REFUSED' },
      })
      expect(mockFetch).not.toHaveBeenCalled()
    })

    it.each([
      ['this repo', 'https://github.com/test-org/c0d3ster'],
      ['this repo in another case', 'https://github.com/Test-Org/C0D3STER.git'],
      ['the template', 'https://github.com/test-org/test-template/'],
      ['another host', 'https://example.com/test-org/client-site'],
      ['a path that climbs', 'https://github.com/test-org/..'],
      ['a deeper path', 'https://github.com/test-org/client-site/tree/main'],
      ['a project without a repo', null],
      ['a missing project', undefined],
    ])('should refuse %s', async (_, url) => {
      mockRepositoryUrl(url)

      await expect(readDefaultBranchHead(projectId)).rejects.toMatchObject({
        extensions: { code: 'GITHUB_REPO_REFUSED' },
      })
      expect(mockFetch).not.toHaveBeenCalled()
    })

    it('should throw GITHUB_NOT_CONFIGURED when GITHUB_TOKEN is missing', async () => {
      mockEnv.GITHUB_TOKEN = undefined

      await expect(readDefaultBranchHead(projectId)).rejects.toMatchObject({
        extensions: { code: 'GITHUB_NOT_CONFIGURED' },
      })
      expect(mockFetch).not.toHaveBeenCalled()

      mockEnv.GITHUB_TOKEN = 'test-github-token'
    })

    it('should not follow the redirect of a renamed repo', async () => {
      mockRoutes({ 'GET ': () => json({}, 301) })

      await expect(readDefaultBranchHead(projectId)).rejects.toMatchObject({
        extensions: { code: 'GITHUB_REQUEST_FAILED' },
      })
      expect(mockFetch.mock.calls[0]![1].redirect).toBe('manual')
    })
  })

  describe('reading files', () => {
    const entry = (path: string, type = 'blob', mode = '100644') => ({
      path,
      type,
      mode,
      sha: `sha-${path}`,
    })

    it('should read the default branch head', async () => {
      mockRoutes({
        'GET ': () => json({ default_branch: 'release/next' }),
        'GET /git/ref/heads/release/next': () =>
          json({ object: { sha: headSha } }),
      })

      await expect(readDefaultBranchHead(projectId)).resolves.toEqual({
        branch: 'release/next',
        sha: headSha,
      })
    })

    it('should reject a response of the wrong shape', async () => {
      mockRoutes({ 'GET ': () => json({ default_branch: 1 }) })

      await expect(readDefaultBranchHead(projectId)).rejects.toMatchObject({
        extensions: { code: 'GITHUB_REQUEST_FAILED' },
      })
    })

    it('should list only files under the given paths', async () => {
      mockRoutes({
        [`GET /git/trees/${headSha}?recursive=1`]: () =>
          json({
            truncated: false,
            tree: [
              entry('src/app', 'tree', '040000'),
              entry('src/app/page.tsx'),
              entry('src/app/link.tsx', 'blob', '120000'),
              entry('src/application.ts'),
              entry('next.config.ts'),
            ],
          }),
      })

      await expect(
        listRepoFiles(projectId, headSha, ['src/app/', 'next.config.ts'])
      ).resolves.toEqual([
        { path: 'src/app/page.tsx', sha: 'sha-src/app/page.tsx' },
        { path: 'next.config.ts', sha: 'sha-next.config.ts' },
      ])
      await expect(listRepoFiles(projectId, headSha)).resolves.toHaveLength(3)
    })

    it('should fail when the list is truncated', async () => {
      mockRoutes({
        [`GET /git/trees/${headSha}?recursive=1`]: () =>
          json({ truncated: true, tree: [] }),
      })

      await expect(listRepoFiles(projectId, headSha)).rejects.toMatchObject({
        extensions: { code: 'GITHUB_REQUEST_FAILED' },
      })
    })

    it('should fetch and decode every file', async () => {
      const text = '\uFEFF<p>Café 🎉</p>\r\n'
      const files = Array.from({ length: 12 }, (_, i) => ({
        path: `f${i}.tsx`,
        sha: `s${i}`,
      }))
      mockRoutes(
        Object.fromEntries(
          files.map(({ sha }) => [
            `GET /git/blobs/${sha}`,
            () =>
              json({
                encoding: 'base64',
                content: Buffer.from(text + sha).toString('base64'),
              }),
          ])
        )
      )

      const contents = await fetchRepoFiles(projectId, files)

      expect([...contents.keys()]).toEqual(files.map(({ path }) => path))
      expect(contents.get('f11.tsx')).toBe(`${text}s11`)
    })

    it('should reject a file that is not text', async () => {
      mockRoutes({
        'GET /git/blobs/s': () =>
          json({
            encoding: 'base64',
            content: Buffer.from([0xff, 0xfe]).toString('base64'),
          }),
      })

      await expect(
        fetchRepoFiles(projectId, [{ path: 'a', sha: 's' }])
      ).rejects.toMatchObject({ extensions: { code: 'GITHUB_REQUEST_FAILED' } })
    })
  })

  describe('createContentBranch', () => {
    const files = [
      { path: 'src/app/page.tsx', content: 'one' },
      { path: 'src/data/site.ts', content: 'two' },
    ]

    it('should create one commit with every file, then the branch', async () => {
      mockRoutes({
        [`GET /git/commits/${headSha}`]: () => json({ tree: { sha: 'base' } }),
        'POST /git/trees': () => json({ sha: 'tree' }, 201),
        'POST /git/commits': () => json({ sha: 'commit' }, 201),
        'POST /git/refs': () => json({}, 201),
      })

      await expect(
        createContentBranch(projectId, {
          branch: 'chore/edit-1',
          baseSha: headSha,
          files,
        })
      ).resolves.toBe('commit')

      expect(sentBody('POST /git/trees')).toEqual({
        base_tree: 'base',
        tree: files.map((file) => ({ ...file, mode: '100644', type: 'blob' })),
      })
      expect(sentBody('POST /git/commits')).toEqual({
        message: 'chore(content): update 2 files',
        tree: 'tree',
        parents: [headSha],
      })
      expect(sentBody('POST /git/refs')).toEqual({
        ref: 'refs/heads/chore/edit-1',
        sha: 'commit',
      })
    })

    it('should never use a commit type that releases', () => {
      expect(contentCommitMessage(1)).toBe('chore(content): update 1 file')
      expect(contentCommitMessage(3, true)).toBe(
        'chore(content): undo edits in 3 files'
      )
    })

    it.each([
      '.github/workflows/CI.yml',
      '.GitHub/CODEOWNERS',
      './.github/workflows/CI.yml',
      'src/../.github/workflows/CI.yml',
      '/src/app/page.tsx',
      '.github\\workflows\\CI.yml',
    ])('should refuse to write %s', async (path) => {
      await expect(
        createContentBranch(projectId, {
          branch: 'edit',
          baseSha: headSha,
          files: [...files, { path, content: '' }],
        })
      ).rejects.toMatchObject({ extensions: { code: 'GITHUB_PATH_REFUSED' } })
      expect(mockFetch).not.toHaveBeenCalled()
    })

    it('should refuse an empty commit', async () => {
      await expect(
        createContentBranch(projectId, {
          branch: 'edit',
          baseSha: headSha,
          files: [],
        })
      ).rejects.toMatchObject({ extensions: { code: 'GITHUB_NO_FILES' } })
    })
  })

  it('should open a pull request', async () => {
    mockRoutes({
      'POST /pulls': () =>
        json({ number: 7, html_url: `${clientUrl}/pull/7` }, 201),
    })

    await expect(
      openPullRequest(projectId, {
        branch: 'edit',
        base: 'main',
        title: 'Title',
        body: 'Body',
      })
    ).resolves.toEqual({ number: 7, url: `${clientUrl}/pull/7` })
    expect(sentBody('POST /pulls')).toEqual({
      head: 'edit',
      base: 'main',
      title: 'Title',
      body: 'Body',
    })
  })

  describe('readCommitChecks', () => {
    let runId = 0
    // Works as a check run and as a workflow run, each run of its own workflow by default
    const run = (
      name: string,
      conclusion: string | null = 'success',
      overrides: Record<string, unknown> = {}
    ) => {
      runId += 1
      return {
        id: runId,
        workflow_id: runId,
        event: 'push',
        name,
        status: conclusion ? 'completed' : 'in_progress',
        conclusion,
        ...overrides,
      }
    }
    const job = (
      name: string,
      conclusion: string | null,
      suiteId: number
    ) =>
      run(name, conclusion, {
        app: { slug: 'github-actions' },
        check_suite: { id: suiteId },
      })
    const mockChecks = ({
      checkRuns = [] as unknown[] | 'forbidden',
      workflowRuns = [] as unknown[],
      statuses = [] as unknown[],
      total = undefined as number | undefined,
    }): void =>
      mockRoutes({
        [`GET /commits/${headSha}/check-runs?per_page=100`]: () =>
          checkRuns === 'forbidden'
            ? json({ message: 'Resource not accessible' }, 403)
            : json({
                total_count: total ?? checkRuns.length,
                check_runs: checkRuns,
              }),
        [`GET /actions/runs?head_sha=${headSha}&per_page=100`]: () =>
          json({
            total_count: workflowRuns.length,
            workflow_runs: workflowRuns,
          }),
        [`GET /commits/${headSha}/status?per_page=100`]: () =>
          json({ total_count: statuses.length, statuses }),
      })

    it('should be pending when nothing has reported yet', async () => {
      mockChecks({})

      await expect(readCommitChecks(projectId, headSha)).resolves.toEqual({
        state: 'pending',
        failed: [],
      })
    })

    it('should succeed when everything passed or was skipped', async () => {
      mockChecks({
        checkRuns: [run('unit'), run('e2e', 'skipped')],
        workflowRuns: [run('CI')],
        statuses: [{ context: 'Vercel', state: 'success' }],
      })

      await expect(readCommitChecks(projectId, headSha)).resolves.toEqual({
        state: 'success',
        failed: [],
      })
    })

    it('should stay pending between jobs while the workflow is running', async () => {
      mockChecks({
        checkRuns: [run('build')],
        workflowRuns: [run('CI', null)],
      })

      await expect(readCommitChecks(projectId, headSha)).resolves.toMatchObject({
        state: 'pending',
      })
    })

    it('should stay pending while a commit status is', async () => {
      mockChecks({
        workflowRuns: [run('CI')],
        statuses: [{ context: 'Vercel', state: 'pending' }],
      })

      await expect(readCommitChecks(projectId, headSha)).resolves.toMatchObject({
        state: 'pending',
      })
    })

    it('should name the failed checks, even with others running', async () => {
      mockChecks({
        checkRuns: [run('unit', 'failure'), run('e2e', null), run('build')],
        workflowRuns: [run('CI', null)],
        statuses: [{ context: 'Vercel', state: 'error' }],
      })

      await expect(readCommitChecks(projectId, headSha)).resolves.toEqual({
        state: 'failure',
        failed: ['unit', 'Vercel'],
      })
    })

    it('should use workflow runs when the token cannot read check runs', async () => {
      mockChecks({
        checkRuns: 'forbidden',
        workflowRuns: [run('CI', 'failure')],
      })

      await expect(readCommitChecks(projectId, headSha)).resolves.toEqual({
        state: 'failure',
        failed: ['CI'],
      })
    })

    it('should throw on a 403 that is not about access', async () => {
      mockRoutes({
        [`GET /commits/${headSha}/check-runs?per_page=100`]: () =>
          json({ message: 'API rate limit exceeded' }, 403),
        [`GET /actions/runs?head_sha=${headSha}&per_page=100`]: () =>
          json({ total_count: 1, workflow_runs: [run('CI')] }),
        [`GET /commits/${headSha}/status?per_page=100`]: () =>
          json({ total_count: 0, statuses: [] }),
      })

      await expect(readCommitChecks(projectId, headSha)).rejects.toMatchObject({
        extensions: { code: 'GITHUB_REQUEST_FAILED' },
      })
    })

    it('should log that app check runs could not be read', async () => {
      const warn = vi.spyOn(logger, 'warn')
      mockChecks({ checkRuns: 'forbidden', workflowRuns: [run('CI')] })

      await readCommitChecks(projectId, headSha)

      expect(warn).toHaveBeenCalledWith('App check runs could not be read', {
        repo: 'client-site',
      })
    })

    it.each([
      [59, 'pending'],
      [61, 'success'],
    ])(
      'should be judged %i seconds after the last report as %s',
      async (seconds, state) => {
        const at = (ago: number): string =>
          new Date(Date.now() - ago * 1000).toISOString()
        mockChecks({
          workflowRuns: [run('CI', 'success', { updated_at: at(600) })],
          statuses: [
            { context: 'Vercel', state: 'success', updated_at: at(seconds) },
          ],
        })

        await expect(
          readCommitChecks(projectId, headSha)
        ).resolves.toMatchObject({ state })
      }
    )

    it('should judge only the newest run of a workflow and event', async () => {
      const older = run('CI', 'failure', { workflow_id: 1 })
      const newer = run('CI', 'success', { workflow_id: 1 })
      mockChecks({ workflowRuns: [newer, older] })

      await expect(readCommitChecks(projectId, headSha)).resolves.toMatchObject({
        state: 'success',
      })
    })

    it.each([
      ['success', 'success'],
      [null, 'pending'],
      ['skipped', 'failure'],
    ])(
      'should judge a cancelled run beside one that ended as %s',
      async (conclusion, state) => {
        mockChecks({
          checkRuns: [job('build', 'cancelled', 5)],
          workflowRuns: [
            run('CI', 'cancelled', { workflow_id: 1, check_suite_id: 5 }),
            run('CI', conclusion, { workflow_id: 1, event: 'pull_request' }),
          ],
        })

        await expect(
          readCommitChecks(projectId, headSha)
        ).resolves.toMatchObject({ state })
      }
    )

    it('should let the workflow run decide how its jobs went', async () => {
      mockChecks({
        checkRuns: [job('optional', 'failure', 5)],
        workflowRuns: [run('CI', 'success', { check_suite_id: 5 })],
      })

      await expect(readCommitChecks(projectId, headSha)).resolves.toEqual({
        state: 'success',
        failed: [],
      })
    })

    it('should name the failed jobs of the failed workflow only', async () => {
      mockChecks({
        checkRuns: [job('optional', 'failure', 5), job('unit', 'failure', 6)],
        workflowRuns: [
          run('Extras', 'success', { check_suite_id: 5 }),
          run('CI', 'failure', { check_suite_id: 6 }),
        ],
      })

      await expect(readCommitChecks(projectId, headSha)).resolves.toEqual({
        state: 'failure',
        failed: ['unit'],
      })
    })

    it('should fail rather than judge from part of the checks', async () => {
      mockChecks({ checkRuns: [run('unit')], total: 101 })

      await expect(readCommitChecks(projectId, headSha)).rejects.toMatchObject({
        extensions: { code: 'GITHUB_REQUEST_FAILED' },
      })
    })
  })

  const pullRequest = (overrides: Record<string, unknown> = {}) => ({
    state: 'open',
    merged: false,
    merge_commit_sha: null,
    mergeable: true,
    rebaseable: true,
    head: {
      ref: 'edit',
      sha: headSha,
      repo: { full_name: 'test-org/client-site' },
    },
    base: {
      repo: { full_name: 'test-org/client-site', default_branch: 'main' },
    },
    ...overrides,
  })

  describe('mergePullRequest', () => {
    const mockRefusedMerge = (
      status: number,
      pr: Record<string, unknown>
    ): void =>
      mockRoutes({
        'PUT /pulls/7/merge': () => json({ message: 'refused' }, status),
        'GET /pulls/7': () => json(pullRequest(pr)),
      })

    it('should rebase merge pinned to the checked commit', async () => {
      mockRoutes({
        'PUT /pulls/7/merge': () => json({ sha: 'merged', merged: true }),
      })

      await expect(mergePullRequest(projectId, 7, headSha)).resolves.toEqual({
        status: 'merged',
        sha: 'merged',
      })
      expect(sentBody('PUT /pulls/7/merge')).toEqual({
        merge_method: 'rebase',
        sha: headSha,
      })
    })

    it.each([{ mergeable: false }, { rebaseable: false }])(
      'should return a conflict for %o',
      async (pr) => {
        mockRefusedMerge(405, pr)

        await expect(mergePullRequest(projectId, 7, headSha)).resolves.toEqual({
          status: 'conflict',
        })
      }
    )

    it('should report a head that moved', async () => {
      mockRefusedMerge(409, {
        head: { ref: 'edit', sha: 'other', repo: null },
      })

      await expect(mergePullRequest(projectId, 7, headSha)).resolves.toEqual({
        status: 'head_changed',
      })
    })

    it('should count an already merged pull request as merged', async () => {
      mockRefusedMerge(405, {
        state: 'closed',
        merged: true,
        merge_commit_sha: 'earlier',
      })

      await expect(mergePullRequest(projectId, 7, headSha)).resolves.toEqual({
        status: 'merged',
        sha: 'earlier',
      })
    })

    it('should report any other refusal as not ready', async () => {
      mockRefusedMerge(405, { mergeable: null })

      await expect(
        mergePullRequest(projectId, 7, headSha)
      ).resolves.toMatchObject({ status: 'not_ready' })
    })

    it('should throw when the merge is forbidden', async () => {
      mockRoutes({ 'PUT /pulls/7/merge': () => json({}, 403) })

      await expect(
        mergePullRequest(projectId, 7, headSha)
      ).rejects.toMatchObject({ extensions: { code: 'GITHUB_REQUEST_FAILED' } })
    })
  })

  describe('closePullRequest', () => {
    it('should close the pull request and delete its branch', async () => {
      mockRoutes({
        'GET /pulls/7': () => json(pullRequest()),
        'PATCH /pulls/7': () => json({}),
        'DELETE /git/refs/heads/edit': () => new Response(null, { status: 204 }),
      })

      await closePullRequest(projectId, 7)

      expect(sentBody('PATCH /pulls/7')).toEqual({ state: 'closed' })
      expect(requests()).toContain('DELETE /git/refs/heads/edit')
    })

    it('should accept a closed pull request whose branch is already deleted', async () => {
      mockRoutes({
        'GET /pulls/7': () => json(pullRequest({ state: 'closed' })),
        'DELETE /git/refs/heads/edit': () =>
          json({ message: 'Reference does not exist' }, 422),
      })

      await expect(closePullRequest(projectId, 7)).resolves.toBeUndefined()
      expect(requests()).not.toContain('PATCH /pulls/7')
    })

    it('should throw when the branch cannot be deleted', async () => {
      mockRoutes({
        'GET /pulls/7': () => json(pullRequest({ state: 'closed' })),
        'DELETE /git/refs/heads/edit': () =>
          json({ message: 'Protected branch' }, 422),
      })

      await expect(closePullRequest(projectId, 7)).rejects.toMatchObject({
        extensions: { code: 'GITHUB_REQUEST_FAILED' },
      })
    })

    it('should refuse to delete the default branch', async () => {
      const head = {
        ref: 'main',
        sha: headSha,
        repo: { full_name: 'test-org/client-site' },
      }
      mockRoutes({ 'GET /pulls/7': () => json(pullRequest({ head })) })

      await expect(closePullRequest(projectId, 7)).rejects.toMatchObject({
        extensions: { code: 'GITHUB_BRANCH_REFUSED' },
      })
      expect(requests()).toEqual(['GET /pulls/7'])
    })

    it('should leave the branch of a fork alone', async () => {
      const head = {
        ref: 'main',
        sha: headSha,
        repo: { full_name: 'someone/client-site' },
      }
      mockRoutes({
        'GET /pulls/7': () => json(pullRequest({ head })),
        'PATCH /pulls/7': () => json({}),
      })

      await expect(closePullRequest(projectId, 7)).resolves.toBeUndefined()
    })
  })

  describe('readMergedSha', () => {
    it('should return the merge commit only when merged', async () => {
      mockRoutes({ 'GET /pulls/7': () => json(pullRequest()) })

      await expect(readMergedSha(projectId, 7)).resolves.toBeNull()

      const merged = pullRequest({
        state: 'closed',
        merged: true,
        merge_commit_sha: 'merged-sha',
      })
      mockRoutes({ 'GET /pulls/7': () => json(merged) })

      await expect(readMergedSha(projectId, 7)).resolves.toBe('merged-sha')
    })
  })

  describe('deleteContentBranch', () => {
    it('should delete a content branch, even one already gone', async () => {
      const route = 'DELETE /git/refs/heads/content/edit-1'
      mockRoutes({
        [route]: () => json({ message: 'Reference does not exist' }, 422),
      })

      await deleteContentBranch(projectId, 'content/edit-1')

      expect(requests()).toEqual([route])
    })

    it('should refuse any other branch', async () => {
      await expect(deleteContentBranch(projectId, 'main')).rejects.toMatchObject(
        { extensions: { code: 'GITHUB_BRANCH_REFUSED' } }
      )
    })
  })

  describe('readCommitDeployment', () => {
    const list = `GET /deployments?sha=${headSha}&per_page=100`
    const status = (id: number) =>
      `GET /deployments/${id}/statuses?per_page=100`

    it('should read the preview URL and production state from GitHub', async () => {
      mockRoutes({
        [list]: () =>
          json([
            { id: 3, environment: 'github-pages' },
            { id: 2, environment: 'Production' },
            { id: 1, environment: 'Preview – client-site' },
          ]),
        [status(1)]: () =>
          json([{ state: 'success', environment_url: 'https://p.vercel.app' }]),
        [status(2)]: () => json([{ state: 'in_progress' }]),
      })

      await expect(readCommitDeployment(projectId, headSha)).resolves.toEqual({
        previewUrl: 'https://p.vercel.app',
        production: 'pending',
      })
    })

    it('should not fail without a preview URL', async () => {
      mockRoutes({
        [list]: () => json([{ id: 1, environment: 'Preview' }]),
        [status(1)]: () => json([]),
      })

      await expect(readCommitDeployment(projectId, headSha)).resolves.toEqual({
        previewUrl: null,
        production: 'none',
      })
    })

    it('should report no deployment yet without a Vercel token', async () => {
      mockEnv.VERCEL_TOKEN = undefined
      mockRoutes({ [list]: () => json([]) })

      await expect(readCommitDeployment(projectId, headSha)).resolves.toEqual({
        previewUrl: null,
        production: 'none',
      })
    })

    it('should count inactive as success only for a deployment that was live', async () => {
      const url = 'https://p.vercel.app'
      mockRoutes({
        [list]: () =>
          json([
            { id: 2, environment: 'Production' },
            { id: 1, environment: 'Preview' },
          ]),
        [status(1)]: () =>
          json([
            { state: 'inactive' },
            { state: 'success', environment_url: url },
          ]),
        [status(2)]: () => json([{ state: 'inactive' }]),
        'GET /deployments?environment=Production&per_page=10': () =>
          json([{ id: 2, environment: 'Production' }]),
      })

      await expect(readCommitDeployment(projectId, headSha)).resolves.toEqual({
        previewUrl: url,
        production: 'failure',
      })
    })

    it('should give no preview URL for a cancelled build', async () => {
      mockRoutes({
        [list]: () => json([{ id: 1, environment: 'Preview' }]),
        [status(1)]: () =>
          json([
            { state: 'inactive', environment_url: 'https://p.vercel.app' },
          ]),
      })

      await expect(readCommitDeployment(projectId, headSha)).resolves.toEqual({
        previewUrl: null,
        production: 'none',
      })
    })

    it.each([
      ['success', 'success'],
      ['in_progress', 'pending'],
      ['failure', 'failure'],
    ])(
      'should judge a cancelled build by a newer one in %s',
      async (newer, production) => {
        mockRoutes({
          [list]: () => json([{ id: 2, environment: 'Production' }]),
          [status(2)]: () => json([{ state: 'inactive' }]),
          'GET /deployments?environment=Production&per_page=10': () =>
            json([
              { id: 3, environment: 'Production' },
              { id: 2, environment: 'Production' },
              { id: 1, environment: 'Production' },
            ]),
          [status(3)]: () => json([{ state: newer }]),
        })

        await expect(
          readCommitDeployment(projectId, headSha)
        ).resolves.toMatchObject({ production })
      }
    )

    it('should read only the project named after the repo', async () => {
      mockRoutes({
        [list]: () =>
          json([
            { id: 2, environment: 'Production – other' },
            { id: 1, environment: 'Production – client-site' },
          ]),
        [status(1)]: () => json([{ state: 'success' }]),
      })

      await expect(
        readCommitDeployment(projectId, headSha)
      ).resolves.toMatchObject({ production: 'success' })
    })

    it.each([
      ['failure', 'failure'],
      ['in_progress', 'pending'],
    ])(
      'should count a %s of any project when none is named after the repo',
      async (other, production) => {
        mockRoutes({
          [list]: () =>
            json([
              { id: 2, environment: 'Production – web' },
              { id: 1, environment: 'Production – docs' },
            ]),
          [status(2)]: () => json([{ state: 'success' }]),
          [status(1)]: () => json([{ state: other }]),
        })

        await expect(
          readCommitDeployment(projectId, headSha)
        ).resolves.toMatchObject({ production })
      }
    )

    it('should ask Vercel when GitHub has no deployment', async () => {
      const meta = {
        githubCommitSha: headSha,
        githubCommitOrg: 'test-org',
        githubCommitRepo: 'client-site',
      }
      mockRoutes({
        [list]: () => json([{ id: 3, environment: 'github-pages' }]),
        [`GET https://api.vercel.com/v7/deployments?sha=${headSha}&limit=100`]:
          () =>
            json({
              deployments: [
                { url: 'p.vercel.app', readyState: 'READY', target: null, meta },
              ],
            }),
      })

      await expect(readCommitDeployment(projectId, headSha)).resolves.toEqual({
        previewUrl: 'https://p.vercel.app',
        production: 'none',
      })
    })
  })
})
