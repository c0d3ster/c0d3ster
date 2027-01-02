import { GraphQLError } from 'graphql'
import { z } from 'zod'

import { Env } from '@/libs/Env'
import { logger } from '@/libs/Logger'

const VERCEL_API = 'https://api.vercel.com'

export async function createVercelProject(repoName: string): Promise<string> {
  const TOKEN = Env.VERCEL_TOKEN
  const ORG = Env.GITHUB_ORG

  if (!TOKEN) {
    throw new GraphQLError(
      'Vercel provisioning is not configured on this server',
      {
        extensions: { code: 'VERCEL_NOT_CONFIGURED' },
      }
    )
  }

  const res = await fetch(`${VERCEL_API}/v10/projects`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: repoName,
      framework: 'nextjs',
      gitRepository: {
        type: 'github',
        repo: `${ORG}/${repoName}`,
      },
    }),
  })

  if (!res.ok) {
    const body = await res.text()
    logger.error('Vercel project creation failed', { status: res.status, body })
    throw new GraphQLError(`Vercel project creation failed: ${body}`, {
      extensions: { code: 'VERCEL_PROJECT_CREATION_FAILED' },
    })
  }

  const data = (await res.json()) as { name: string }
  const stagingUrl = `https://${data.name}.vercel.app`

  logger.info('Vercel project created', { repoName, stagingUrl })

  return stagingUrl
}

export async function addVercelEnvVar(
  projectName: string,
  key: string,
  value: string,
  targets: ('production' | 'preview' | 'development')[] = [
    'production',
    'preview',
    'development',
  ]
): Promise<void> {
  const TOKEN = Env.VERCEL_TOKEN

  if (!TOKEN) {
    throw new GraphQLError(
      'Vercel provisioning is not configured on this server',
      {
        extensions: { code: 'VERCEL_NOT_CONFIGURED' },
      }
    )
  }

  const res = await fetch(`${VERCEL_API}/v10/projects/${projectName}/env`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      key,
      value,
      type: 'encrypted',
      target: targets,
    }),
  })

  if (!res.ok) {
    const body = await res.text()
    logger.error('Failed to add Vercel env var', {
      projectName,
      key,
      status: res.status,
      body,
    })
    throw new GraphQLError(`Failed to add Vercel env var ${key}: ${body}`, {
      extensions: { code: 'VERCEL_ENV_VAR_FAILED' },
    })
  }

  logger.info('Vercel env var added', { projectName, key })
}

export async function deleteVercelProject(projectName: string): Promise<void> {
  const TOKEN = Env.VERCEL_TOKEN

  if (!TOKEN) {
    return
  }

  const res = await fetch(`${VERCEL_API}/v9/projects/${projectName}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${TOKEN}`,
    },
  })

  if (!res.ok && res.status !== 404) {
    const body = await res.text()
    logger.error('Vercel project deletion failed', {
      projectName,
      status: res.status,
      body,
    })
    return
  }

  logger.info('Vercel project deleted', { projectName })
}

// `none` means there is no production deployment for the commit yet
export type DeployState = 'none' | 'pending' | 'success' | 'failure'

export type CommitDeployment = {
  // Null until the preview is ready, or when there is none
  previewUrl: string | null
  production: DeployState
}

// A cancelled build says nothing by itself: a newer commit may have replaced it
export type BuildState = DeployState | 'cancelled'

/** One state for a commit built by several projects: any failure or pending build counts. */
export const combineDeployStates = (states: DeployState[]): DeployState => {
  if (states.includes('failure')) return 'failure'
  if (states.includes('pending')) return 'pending'
  return states.includes('success') ? 'success' : 'none'
}

/**
 * What a cancelled production build amounts to, from the newer builds of its
 * project: they include its commit, so one success means the change is live.
 */
export const successorState = (newer: BuildState[]): DeployState => {
  if (newer.includes('success')) return 'success'
  return newer.includes('pending') ? 'pending' : 'failure'
}

const deploymentsSchema = z.object({
  deployments: z.array(
    z.object({
      url: z.string(),
      // The Vercel project's name and ID
      name: z.string().nullish(),
      projectId: z.string().nullish(),
      created: z.number().nullish(),
      readyState: z.string(),
      readySubstate: z.string().nullish(),
      target: z.string().nullish(),
      meta: z.record(z.string(), z.unknown()).nullish(),
    })
  ),
})

type VercelDeployment = z.infer<typeof deploymentsSchema>['deployments'][number]

const toDeployState = ({
  readyState,
  readySubstate,
}: VercelDeployment): BuildState => {
  // Staged is built but not serving the production domain
  if (readyState === 'READY') {
    return readySubstate === 'STAGED' ? 'pending' : 'success'
  }
  if (readyState === 'CANCELED') return 'cancelled'
  return ['ERROR', 'DELETED', 'BLOCKED'].includes(readyState)
    ? 'failure'
    : 'pending'
}

/** Reads how a commit of a `GITHUB_ORG` repo was deployed, for repos without GitHub deployments. */
export const readVercelDeployment = async (
  repoName: string,
  commitSha: string
): Promise<CommitDeployment> => {
  const TOKEN = Env.VERCEL_TOKEN
  const ORG = Env.GITHUB_ORG

  if (!TOKEN) {
    throw new GraphQLError('Vercel is not configured on this server', {
      extensions: { code: 'VERCEL_NOT_CONFIGURED' },
    })
  }

  const fail = (details: Record<string, unknown>): never => {
    logger.error('Vercel deployment lookup failed', { repoName, ...details })
    throw new GraphQLError('Vercel deployment lookup failed', {
      extensions: { code: 'VERCEL_DEPLOYMENT_LOOKUP_FAILED' },
    })
  }

  // The Vercel project may be named differently from the repo, so match on the commit's repo.
  // Newest first.
  const repo = `${ORG}/${repoName}`.toLowerCase()
  const listDeployments = async (query: string): Promise<VercelDeployment[]> => {
    const res = await fetch(
      `${VERCEL_API}/v7/deployments?${query}&limit=100`,
      { headers: { Authorization: `Bearer ${TOKEN}` } }
    )
    if (!res.ok) return fail({ status: res.status, body: await res.text() })

    const parsed = deploymentsSchema.safeParse(await res.json())
    if (!parsed.success) return fail({ error: z.prettifyError(parsed.error) })

    return parsed.data.deployments.filter(
      ({ meta }) =>
        `${meta?.githubCommitOrg}/${meta?.githubCommitRepo}`.toLowerCase() ===
        repo
    )
  }

  const deployments = (
    await listDeployments(`sha=${encodeURIComponent(commitSha)}`)
  ).filter(({ meta }) => meta?.githubCommitSha === commitSha)

  // Several Vercel projects can build one repo. The one named after it is the site, as
  // provisioning creates it; without that one, every project's newest deployment counts.
  const newestPerProject = (
    matches: VercelDeployment[]
  ): VercelDeployment[] => {
    const own = matches.find(
      ({ name }) => name?.toLowerCase() === repoName.toLowerCase()
    )
    if (own) return [own]

    const newest = new Map<string | null | undefined, VercelDeployment>()
    for (const deployment of matches) {
      if (!newest.has(deployment.projectId)) {
        newest.set(deployment.projectId, deployment)
      }
    }
    return [...newest.values()]
  }

  const readProductionState = async (
    deployment: VercelDeployment
  ): Promise<DeployState> => {
    const state = toDeployState(deployment)
    if (state !== 'cancelled') return state

    const { projectId, created } = deployment
    if (!projectId || !created) return 'failure'
    const newer = await listDeployments(
      `projectId=${encodeURIComponent(projectId)}&target=production&since=${created}`
    )
    return successorState(
      newer
        .filter((other) => (other.created ?? 0) > created)
        .map(toDeployState)
    )
  }

  const previews = newestPerProject(
    deployments.filter(({ target }) => !target)
  )
  const productions = newestPerProject(
    deployments.filter(({ target }) => target === 'production')
  )
  const isPreviewReady = previews.every(
    (preview) => toDeployState(preview) === 'success'
  )

  return {
    previewUrl:
      isPreviewReady && previews[0] ? `https://${previews[0].url}` : null,
    production: combineDeployStates(
      await Promise.all(productions.map(readProductionState))
    ),
  }
}
