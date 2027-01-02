import { eq } from 'drizzle-orm'
import { GraphQLError } from 'graphql'
import sodium from 'libsodium-wrappers'
import { Buffer } from 'node:buffer'
import { createSign } from 'node:crypto'
import { z } from 'zod'

import { db } from '@/libs/DB'
import { Env } from '@/libs/Env'
import { logger } from '@/libs/Logger'
import { schemas } from '@/models'

import type {
  BuildState,
  CommitDeployment,
  DeployState,
} from './VercelService'

import {
  combineDeployStates,
  readVercelDeployment,
  successorState,
} from './VercelService'

const GITHUB_API = 'https://api.github.com'

type GitHubRepo = {
  html_url: string
  name: string
  ssh_url: string
  clone_url: string
}

export async function createRepoFromTemplate(
  repoName: string,
  description?: string
): Promise<GitHubRepo> {
  const TOKEN = Env.GITHUB_TOKEN
  const ORG = Env.GITHUB_ORG
  const TEMPLATE_REPO = Env.GITHUB_TEMPLATE_REPO

  if (!TOKEN || !ORG || !TEMPLATE_REPO) {
    throw new GraphQLError(
      'GitHub provisioning is not configured on this server',
      { extensions: { code: 'GITHUB_NOT_CONFIGURED' } }
    )
  }

  const res = await fetch(
    `${GITHUB_API}/repos/${ORG}/${TEMPLATE_REPO}/generate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${TOKEN}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        owner: ORG,
        name: repoName,
        private: true,
        description: description ?? `Auto-provisioned repo for ${repoName}`,
        include_all_branches: false,
      }),
    }
  )

  if (!res.ok) {
    const body = await res.text()
    logger.error('GitHub repo creation failed', { status: res.status, body })
    throw new GraphQLError(`GitHub repo creation failed: ${body}`, {
      extensions: { code: 'GITHUB_REPO_CREATION_FAILED' },
    })
  }

  return res.json() as Promise<GitHubRepo>
}

// Workflow in the template repo that runs `pnpm bootstrap` and pushes the result to main
const BOOTSTRAP_WORKFLOW = 'bootstrap.yml'
// Secret the workflow pushes and opens its PR with: GITHUB_TOKEN cannot change files under
// .github/workflows, and the server's own PAT is too powerful to leave in a client repo
const BOOTSTRAP_SECRET = 'BOOTSTRAP_TOKEN'
// A repo generated from a template takes a moment before its secrets and workflows are reachable
const RETRY_ATTEMPTS = 6
const RETRY_MS = 5_000

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms))

const githubHeaders = (token: string): Record<string, string> => ({
  Authorization: `Bearer ${token}`,
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
  'Content-Type': 'application/json',
})

const failBootstrap = async (
  res: Response,
  message: string
): Promise<never> => {
  const body = await res.text()
  logger.error(message, { status: res.status, body })
  throw new GraphQLError(`${message}: ${body}`, {
    extensions: { code: 'GITHUB_BOOTSTRAP_FAILED' },
  })
}

// Retries while GitHub answers 404 for a repo that has not finished generating
const fetchWhenReady = async (
  url: string,
  init: RequestInit,
  failure: string
): Promise<Response> => {
  for (let attempt = 1; attempt < RETRY_ATTEMPTS; attempt++) {
    const res = await fetch(url, init)
    if (res.ok) return res
    if (res.status !== 404) return failBootstrap(res, failure)
    await sleep(RETRY_MS)
  }

  const res = await fetch(url, init)
  return res.ok ? res : failBootstrap(res, failure)
}

const base64Url = (value: string | Buffer): string =>
  Buffer.from(value).toString('base64url')

// Short-lived JWT that authenticates as the GitHub App itself
const createAppJwt = (appId: string, privateKey: string): string => {
  const now = Math.floor(Date.now() / 1000)
  const unsigned = [
    base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' })),
    // iat is backdated to allow for clock drift, 10 minutes is GitHub's maximum lifetime
    base64Url(JSON.stringify({ iat: now - 60, exp: now + 540, iss: appId })),
  ].join('.')
  const signature = createSign('RSA-SHA256').update(unsigned).sign(privateKey)

  return `${unsigned}.${base64Url(signature)}`
}

/**
 * Mints an installation token that can only touch the new repo, for an hour,
 * with just the permissions the bootstrap workflow needs. Leaving it behind
 * as a repo secret is harmless once it expires, unlike the server's own PAT.
 */
const createBootstrapToken = async (repoName: string): Promise<string> => {
  const APP_ID = Env.GITHUB_APP_ID
  const PRIVATE_KEY = Env.GITHUB_APP_PRIVATE_KEY
  const ORG = Env.GITHUB_ORG

  if (!APP_ID || !PRIVATE_KEY) {
    throw new GraphQLError(
      'GitHub App bootstrap is not configured on this server',
      { extensions: { code: 'GITHUB_NOT_CONFIGURED' } }
    )
  }

  // Env files often hold the PEM on one line with escaped newlines
  const headers = githubHeaders(
    createAppJwt(APP_ID, PRIVATE_KEY.replace(/\\n/g, '\n'))
  )

  const installationRes = await fetchWhenReady(
    `${GITHUB_API}/repos/${ORG}/${repoName}/installation`,
    { headers },
    'GitHub App installation lookup failed'
  )
  const { id } = (await installationRes.json()) as { id: number }

  const tokenRes = await fetchWhenReady(
    `${GITHUB_API}/app/installations/${id}/access_tokens`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({
        repositories: [repoName],
        permissions: {
          contents: 'write',
          pull_requests: 'write',
          workflows: 'write',
        },
      }),
    },
    'GitHub App token creation failed'
  )
  const { token } = (await tokenRes.json()) as { token: string }

  return token
}

const encryptSecret = async (
  value: string,
  publicKey: string
): Promise<string> => {
  await sodium.ready
  const key = sodium.from_base64(publicKey, sodium.base64_variants.ORIGINAL)
  const sealed = sodium.crypto_box_seal(value, key)
  return sodium.to_base64(sealed, sodium.base64_variants.ORIGINAL)
}

/**
 * Starts the template's bootstrap workflow so the new repo keeps only the
 * selected features, and returns without waiting for it to finish. The
 * workflow opens a pull request with the pruned code, so the repo starts
 * with a reviewable record of what was removed.
 * Feature ids the template does not know are ignored by its bootstrap script.
 */
export const bootstrapRepo = async (
  repoName: string,
  features: string[]
): Promise<void> => {
  const TOKEN = Env.GITHUB_TOKEN
  const ORG = Env.GITHUB_ORG

  if (!TOKEN || !ORG) {
    throw new GraphQLError(
      'GitHub provisioning is not configured on this server',
      { extensions: { code: 'GITHUB_NOT_CONFIGURED' } }
    )
  }

  // Minted first so a missing App config fails before the secret is touched
  const bootstrapToken = await createBootstrapToken(repoName)

  const repoUrl = `${GITHUB_API}/repos/${ORG}/${repoName}`
  const headers = githubHeaders(TOKEN)

  const keyRes = await fetchWhenReady(
    `${repoUrl}/actions/secrets/public-key`,
    { headers },
    'GitHub bootstrap secret key lookup failed'
  )
  const { key_id: keyId, key } = (await keyRes.json()) as {
    key_id: string
    key: string
  }

  await fetchWhenReady(
    `${repoUrl}/actions/secrets/${BOOTSTRAP_SECRET}`,
    {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        encrypted_value: await encryptSecret(bootstrapToken, key),
        key_id: keyId,
      }),
    },
    'GitHub bootstrap secret creation failed'
  )

  await fetchWhenReady(
    `${repoUrl}/actions/workflows/${BOOTSTRAP_WORKFLOW}/dispatches`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({
        ref: 'main',
        inputs: { features: features.join(',') },
      }),
    },
    'GitHub bootstrap dispatch failed'
  )

  logger.info('GitHub bootstrap started', { repoName, features })
}

export async function deleteRepo(repoName: string): Promise<void> {
  const TOKEN = Env.GITHUB_TOKEN
  const ORG = Env.GITHUB_ORG

  if (!TOKEN || !ORG) {
    throw new GraphQLError(
      'GitHub provisioning is not configured on this server',
      { extensions: { code: 'GITHUB_NOT_CONFIGURED' } }
    )
  }

  const res = await fetch(`${GITHUB_API}/repos/${ORG}/${repoName}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    },
  })

  if (!res.ok && res.status !== 404) {
    const body = await res.text()
    logger.error('GitHub repo deletion failed', {
      repoName,
      status: res.status,
      body,
    })
    throw new GraphQLError(`GitHub repo deletion failed: ${body}`, {
      extensions: { code: 'GITHUB_REPO_DELETION_FAILED' },
    })
  }

  logger.info('GitHub repo deleted', { repoName })
}

// This repo. The server must never edit itself, whatever a project row says.
const OWN_REPO = 'c0d3ster'
const MAX_PARALLEL_READS = 10
const PAGE_SIZE = 100

type ClientRepo = {
  name: string
  url: string
  headers: Record<string, string>
}

const refuseRepo = (projectId: string, reason: string): never => {
  logger.error('Client repo refused', { projectId, reason })
  throw new GraphQLError(`This project's repository can't be used: ${reason}`, {
    extensions: { code: 'GITHUB_REPO_REFUSED' },
  })
}

/**
 * The one way to reach a client repo. Callers pass a project, never a repo, so
 * only a repo saved as a project's `repositoryUrl` can be read or changed.
 */
const getClientRepo = async (projectId: string): Promise<ClientRepo> => {
  const TOKEN = Env.GITHUB_TOKEN
  const ORG = Env.GITHUB_ORG
  const TEMPLATE_REPO = Env.GITHUB_TEMPLATE_REPO

  if (!TOKEN || !ORG || !TEMPLATE_REPO) {
    throw new GraphQLError('GitHub is not configured on this server', {
      extensions: { code: 'GITHUB_NOT_CONFIGURED' },
    })
  }

  const [project] = await db
    .select({ repositoryUrl: schemas.projects.repositoryUrl })
    .from(schemas.projects)
    .where(eq(schemas.projects.id, projectId))
  if (!project?.repositoryUrl) {
    return refuseRepo(projectId, 'the project has no repository')
  }

  const match =
    /^https:\/\/github\.com\/([\w-]+)\/([\w.-]+?)(?:\.git)?\/?$/i.exec(
      project.repositoryUrl
    )
  const [, owner, name] = match ?? []
  // A name of only dots would change which API path is called
  if (!owner || !name || /^\.+$/.test(name)) {
    return refuseRepo(projectId, 'not a GitHub repository URL')
  }
  if (owner.toLowerCase() !== ORG.toLowerCase()) {
    return refuseRepo(projectId, 'outside the GitHub organization')
  }
  if ([OWN_REPO, TEMPLATE_REPO.toLowerCase()].includes(name.toLowerCase())) {
    return refuseRepo(projectId, 'not a client repository')
  }

  return {
    name,
    url: `${GITHUB_API}/repos/${ORG}/${name}`,
    headers: githubHeaders(TOKEN),
  }
}

const sendToRepo = (
  repo: ClientRepo,
  path: string,
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' = 'GET',
  body?: unknown
): Promise<Response> =>
  fetch(`${repo.url}${path}`, {
    method,
    headers: repo.headers,
    // GitHub redirects a renamed repo's old name, which could lead to a refused repo
    redirect: 'manual',
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })

const failRequest = (
  repo: ClientRepo,
  action: string,
  details: Record<string, unknown>
): never => {
  logger.error('GitHub request failed', { repo: repo.name, action, ...details })
  throw new GraphQLError(`GitHub request failed: ${action}`, {
    extensions: { code: 'GITHUB_REQUEST_FAILED' },
  })
}

const failResponse = async (
  repo: ClientRepo,
  action: string,
  res: Response
): Promise<never> =>
  failRequest(repo, action, { status: res.status, body: await res.text() })

const parseResponse = async <Schema extends z.ZodType>(
  repo: ClientRepo,
  action: string,
  res: Response,
  schema: Schema
): Promise<z.infer<Schema>> => {
  if (!res.ok) return failResponse(repo, action, res)

  const parsed = schema.safeParse(await res.json())
  if (!parsed.success) {
    return failRequest(repo, action, { error: z.prettifyError(parsed.error) })
  }
  return parsed.data
}

const readFromRepo = async <Schema extends z.ZodType>(
  repo: ClientRepo,
  action: string,
  path: string,
  schema: Schema
): Promise<z.infer<Schema>> =>
  parseResponse(repo, action, await sendToRepo(repo, path), schema)

const refPath = (branch: string): string =>
  `heads/${branch.split('/').map(encodeURIComponent).join('/')}`

const shaSchema = z.object({ sha: z.string().min(1) })

type BranchHead = { branch: string; sha: string }

export const readDefaultBranchHead = async (
  projectId: string
): Promise<BranchHead> => {
  const repo = await getClientRepo(projectId)
  const { default_branch: branch } = await readFromRepo(
    repo,
    'read repository',
    '',
    z.object({ default_branch: z.string().min(1) })
  )
  const { object } = await readFromRepo(
    repo,
    'read default branch',
    `/git/ref/${refPath(branch)}`,
    z.object({ object: shaSchema })
  )
  return { branch, sha: object.sha }
}

// `sha` is the file's blob, not a commit
type RepoFile = { path: string; sha: string }

const SYMLINK_MODE = '120000'

/**
 * Lists the files at a commit, without their content. `paths` are files or
 * folders from the repo root; leave it out to list everything.
 */
export const listRepoFiles = async (
  projectId: string,
  commitSha: string,
  paths?: string[]
): Promise<RepoFile[]> => {
  const repo = await getClientRepo(projectId)
  const { tree, truncated } = await readFromRepo(
    repo,
    'list files',
    `/git/trees/${encodeURIComponent(commitSha)}?recursive=1`,
    z.object({
      truncated: z.boolean(),
      tree: z.array(
        z.object({
          path: z.string(),
          mode: z.string(),
          type: z.string(),
          sha: z.string(),
        })
      ),
    })
  )
  if (truncated) {
    return failRequest(repo, 'list files', { error: 'The list is truncated' })
  }

  const roots = paths?.map((path) => path.replace(/\/+$/, ''))
  return tree
    .filter(({ type, mode }) => type === 'blob' && mode !== SYMLINK_MODE)
    .filter(
      ({ path }) =>
        !roots ||
        roots.some((root) => path === root || path.startsWith(`${root}/`))
    )
    .map(({ path, sha }) => ({ path, sha }))
}

/** Fetches the content of files from `listRepoFiles`, keyed by path. */
export const fetchRepoFiles = async (
  projectId: string,
  files: RepoFile[]
): Promise<Map<string, string>> => {
  const repo = await getClientRepo(projectId)
  // Fails on anything that isn't text, which would be damaged when written back
  const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })

  const fetchFile = async ({
    path,
    sha,
  }: RepoFile): Promise<[string, string]> => {
    const { content } = await readFromRepo(
      repo,
      'read file',
      `/git/blobs/${encodeURIComponent(sha)}`,
      z.object({ content: z.string(), encoding: z.literal('base64') })
    )
    try {
      return [path, decoder.decode(Buffer.from(content, 'base64'))]
    } catch {
      return failRequest(repo, 'read file', { path, error: 'Not UTF-8 text' })
    }
  }

  const contents = new Map<string, string>()
  for (let start = 0; start < files.length; start += MAX_PARALLEL_READS) {
    const batch = files.slice(start, start + MAX_PARALLEL_READS)
    for (const [path, content] of await Promise.all(batch.map(fetchFile))) {
      contents.set(path, content)
    }
  }
  return contents
}

/**
 * Built only from a count, so client text can't break commitlint or start a
 * release. An undo is a plain chore too: `revert:` would release.
 */
export const contentCommitMessage = (
  fileCount: number,
  isUndo = false
): string => {
  const files = fileCount === 1 ? '1 file' : `${fileCount} files`
  return `chore(content): ${isUndo ? 'undo edits in' : 'update'} ${files}`
}

const assertWritablePath = (path: string): void => {
  const segments = path.split('/')
  const isMalformed =
    path.includes('\\') ||
    segments.some((segment) => ['', '.', '..'].includes(segment))
  const isProtected = ['.github', '.git'].includes(
    segments[0]?.toLowerCase() ?? ''
  )
  if (!isMalformed && !isProtected) return

  throw new GraphQLError(`This file can't be changed: ${path}`, {
    extensions: { code: 'GITHUB_PATH_REFUSED' },
  })
}

type ContentBranchInput = {
  // New branch to create
  branch: string
  // Commit to build on
  baseSha: string
  // Full new content of each file
  files: { path: string; content: string }[]
  isUndo?: boolean
}

/** Creates a branch holding one commit with all the files, and returns that commit's SHA. */
export const createContentBranch = async (
  projectId: string,
  { branch, baseSha, files, isUndo }: ContentBranchInput
): Promise<string> => {
  const repo = await getClientRepo(projectId)
  if (files.length === 0) {
    throw new GraphQLError('There are no files to change', {
      extensions: { code: 'GITHUB_NO_FILES' },
    })
  }
  files.forEach(({ path }) => assertWritablePath(path))

  const base = await readFromRepo(
    repo,
    'read base commit',
    `/git/commits/${encodeURIComponent(baseSha)}`,
    z.object({ tree: shaSchema })
  )
  const tree = await parseResponse(
    repo,
    'create tree',
    await sendToRepo(repo, '/git/trees', 'POST', {
      base_tree: base.tree.sha,
      tree: files.map(({ path, content }) => ({
        path,
        mode: '100644',
        type: 'blob',
        content,
      })),
    }),
    shaSchema
  )
  const commit = await parseResponse(
    repo,
    'create commit',
    await sendToRepo(repo, '/git/commits', 'POST', {
      message: contentCommitMessage(files.length, isUndo),
      tree: tree.sha,
      parents: [baseSha],
    }),
    shaSchema
  )
  // Last, so a failure above leaves no branch behind
  const refRes = await sendToRepo(repo, '/git/refs', 'POST', {
    ref: `refs/heads/${branch}`,
    sha: commit.sha,
  })
  if (!refRes.ok) return failResponse(repo, 'create branch', refRes)

  logger.info('Content branch created', { repo: repo.name, branch })
  return commit.sha
}

type PullRequestInput = {
  branch: string
  // Branch to merge into
  base: string
  title: string
  body: string
}

type OpenedPullRequest = { number: number; url: string }

export const openPullRequest = async (
  projectId: string,
  { branch, base, title, body }: PullRequestInput
): Promise<OpenedPullRequest> => {
  const repo = await getClientRepo(projectId)
  const { number, html_url: url } = await parseResponse(
    repo,
    'open pull request',
    await sendToRepo(repo, '/pulls', 'POST', {
      head: branch,
      base,
      title,
      body,
    }),
    z.object({ number: z.number().int(), html_url: z.string() })
  )
  return { number, url }
}

type CommitChecks = {
  state: 'pending' | 'success' | 'failure'
  // Names of the checks that failed
  failed: string[]
}

const PASSING_CONCLUSIONS = ['success', 'neutral', 'skipped']
// The app behind the check runs of workflow jobs
const ACTIONS_APP = 'github-actions'
// How long the reports on a commit must stay unchanged before they count as a pass. The first
// reporter can pass before the others have registered.
const SETTLE_MS = 60_000

const runSchema = z.object({
  name: z.string().nullish(),
  status: z.string().nullable(),
  conclusion: z.string().nullable(),
})

const checkRunSchema = runSchema.extend({
  app: z.object({ slug: z.string().nullish() }).nullish(),
  check_suite: z.object({ id: z.number() }).nullish(),
  started_at: z.string().nullish(),
  completed_at: z.string().nullish(),
})

const workflowRunSchema = runSchema.extend({
  id: z.number(),
  workflow_id: z.number(),
  event: z.string(),
  check_suite_id: z.number().nullish(),
  updated_at: z.string().nullish(),
})

type WorkflowRun = z.infer<typeof workflowRunSchema>

type CheckResult = {
  name: string
  state: CommitChecks['state']
  // When it last changed, or 0 if GitHub did not say
  changedAt: number
  // Ties a job to its workflow run
  suiteId?: number
}

const toTime = (timestamp: string | null | undefined): number =>
  timestamp ? Date.parse(timestamp) : 0

const toCheckResult = (
  { name, status, conclusion }: z.infer<typeof runSchema>,
  changedAt: string | null | undefined,
  suiteId?: number
): CheckResult => {
  const result = {
    name: name ?? 'Unnamed check',
    changedAt: toTime(changedAt),
    suiteId,
  }
  if (status !== 'completed') return { ...result, state: 'pending' }
  const passed = PASSING_CONCLUSIONS.includes(conclusion ?? '')
  return { ...result, state: passed ? 'success' : 'failure' }
}

/**
 * Keeps the newest run of each workflow and event. A cancelled one is also
 * dropped when the same workflow ran for another event, as a concurrency group
 * cancels the run that the other one replaces.
 */
const currentRuns = (runs: WorkflowRun[]): WorkflowRun[] => {
  const newest = new Map<string, WorkflowRun>()
  for (const run of runs) {
    const key = `${run.workflow_id}:${run.event}`
    if ((newest.get(key)?.id ?? 0) < run.id) newest.set(key, run)
  }
  const kept = [...newest.values()]
  return kept.filter(
    ({ conclusion, workflow_id: workflowId }) =>
      conclusion !== 'cancelled' ||
      !kept.some(
        (other) =>
          other.workflow_id === workflowId &&
          !['cancelled', 'skipped'].includes(other.conclusion ?? '')
      )
  )
}

const failedNames = (checks: CheckResult[]): string[] =>
  checks.filter(({ state }) => state === 'failure').map(({ name }) => name)

/**
 * Combines check runs, workflow runs and commit statuses. Workflow runs are
 * needed even when check runs are readable: a job that `needs` another has no
 * check run until that one ends, so the check runs alone can all look finished
 * halfway through. They also decide how workflow jobs went, since a job with
 * `continue-on-error` fails its check run but not its workflow.
 */
export const readCommitChecks = async (
  projectId: string,
  commitSha: string
): Promise<CommitChecks> => {
  const repo = await getClientRepo(projectId)
  const sha = encodeURIComponent(commitSha)

  // A partial list could hide a failure, so refuse to judge from one
  const assertComplete = (total: number, read: number): void => {
    if (total > read) {
      failRequest(repo, 'read checks', { error: `${total} checks, read ${read}` })
    }
  }

  const readCheckRuns = async (): Promise<{
    jobs: CheckResult[]
    appChecks: CheckResult[]
  }> => {
    const action = 'read check runs'
    const res = await sendToRepo(
      repo,
      `/commits/${sha}/check-runs?per_page=${PAGE_SIZE}`
    )
    if (res.status === 403) {
      const body = await res.text()
      // A rate limit is also a 403, and must not pass for a commit without checks
      if (!body.includes('Resource not accessible')) {
        return failRequest(repo, action, { status: res.status, body })
      }
      // Fine-grained tokens may not be able to read check runs; workflow runs cover the jobs
      logger.warn('App check runs could not be read', { repo: repo.name })
      return { jobs: [], appChecks: [] }
    }
    const { total_count: total, check_runs: runs } = await parseResponse(
      repo,
      action,
      res,
      z.object({
        total_count: z.number(),
        check_runs: z.array(checkRunSchema),
      })
    )
    assertComplete(total, runs.length)
    const toResults = (isJob: boolean): CheckResult[] =>
      runs
        .filter(({ app }) => (app?.slug === ACTIONS_APP) === isJob)
        .map((run) =>
          toCheckResult(
            run,
            run.completed_at ?? run.started_at,
            run.check_suite?.id
          )
        )
    return { jobs: toResults(true), appChecks: toResults(false) }
  }

  const readWorkflowRuns = async (): Promise<CheckResult[]> => {
    const { total_count: total, workflow_runs: runs } = await readFromRepo(
      repo,
      'read workflow runs',
      `/actions/runs?head_sha=${sha}&per_page=${PAGE_SIZE}`,
      z.object({
        total_count: z.number(),
        workflow_runs: z.array(workflowRunSchema),
      })
    )
    assertComplete(total, runs.length)
    return currentRuns(runs).map((run) =>
      toCheckResult(run, run.updated_at, run.check_suite_id ?? undefined)
    )
  }

  const readStatuses = async (): Promise<CheckResult[]> => {
    const { total_count: total, statuses } = await readFromRepo(
      repo,
      'read commit statuses',
      `/commits/${sha}/status?per_page=${PAGE_SIZE}`,
      z.object({
        total_count: z.number(),
        statuses: z.array(
          z.object({
            context: z.string(),
            state: z.enum(['pending', 'success', 'failure', 'error']),
            updated_at: z.string().nullish(),
          })
        ),
      })
    )
    assertComplete(total, statuses.length)
    return statuses.map(({ context, state, updated_at: updatedAt }) => ({
      name: context,
      state: state === 'error' ? 'failure' : state,
      changedAt: toTime(updatedAt),
    }))
  }

  const [{ jobs, appChecks }, workflowRuns, statuses] = await Promise.all([
    readCheckRuns(),
    readWorkflowRuns(),
    readStatuses(),
  ])

  // Name the failed jobs of a failed workflow, or the workflow when no job is known
  const failedWorkflows = workflowRuns
    .filter(({ state }) => state === 'failure')
    .flatMap(({ name, suiteId }) => {
      const names = failedNames(
        jobs.filter((job) => suiteId !== undefined && job.suiteId === suiteId)
      )
      return names.length > 0 ? names : [name]
    })
  const failed = [
    ...new Set([
      ...failedWorkflows,
      ...failedNames(appChecks),
      ...failedNames(statuses),
    ]),
  ]
  if (failed.length > 0) return { state: 'failure', failed }

  const reports = [...appChecks, ...workflowRuns, ...statuses]
  const lastChange = Math.max(0, ...reports.map(({ changedAt }) => changedAt))
  const isPending =
    reports.length === 0 ||
    reports.some(({ state }) => state === 'pending') ||
    Date.now() - lastChange < SETTLE_MS
  return { state: isPending ? 'pending' : 'success', failed: [] }
}

const pullRequestSchema = z.object({
  state: z.enum(['open', 'closed']),
  merged: z.boolean(),
  merge_commit_sha: z.string().nullable(),
  mergeable: z.boolean().nullable(),
  rebaseable: z.boolean().nullish(),
  head: z.object({
    ref: z.string(),
    sha: z.string(),
    // Null when the fork it came from was deleted
    repo: z.object({ full_name: z.string() }).nullable(),
  }),
  base: z.object({
    repo: z.object({ full_name: z.string(), default_branch: z.string() }),
  }),
})

const readPullRequest = (
  repo: ClientRepo,
  prNumber: number
): Promise<z.infer<typeof pullRequestSchema>> =>
  readFromRepo(
    repo,
    'read pull request',
    `/pulls/${prNumber}`,
    pullRequestSchema
  )

type MergeResult =
  // `sha` is the new commit on the base branch
  | { status: 'merged'; sha: string }
  | { status: 'conflict' }
  // The branch no longer ends at the commit that was checked
  | { status: 'head_changed' }
  // GitHub refused for another reason, such as a base branch that just moved. May work later.
  | { status: 'not_ready'; reason: string }

/**
 * Rebase merges a pull request, only if its head is still `headSha`. Safe to
 * repeat: a pull request already merged at that commit counts as merged.
 */
export const mergePullRequest = async (
  projectId: string,
  prNumber: number,
  headSha: string
): Promise<MergeResult> => {
  const repo = await getClientRepo(projectId)
  const action = 'merge pull request'
  const res = await sendToRepo(repo, `/pulls/${prNumber}/merge`, 'PUT', {
    merge_method: 'rebase',
    sha: headSha,
  })
  if (res.status !== 405 && res.status !== 409) {
    const { sha } = await parseResponse(repo, action, res, shaSchema)
    logger.info('Pull request merged', { repo: repo.name, prNumber, sha })
    return { status: 'merged', sha }
  }

  // GitHub answers the same way for several causes, so the pull request tells them apart
  const reason = await res.text()
  const pr = await readPullRequest(repo, prNumber)
  logger.warn('Pull request not merged', { repo: repo.name, prNumber, reason })
  if (pr.head.sha !== headSha) return { status: 'head_changed' }
  if (pr.merged && pr.merge_commit_sha) {
    return { status: 'merged', sha: pr.merge_commit_sha }
  }
  if (pr.state === 'closed') {
    return failRequest(repo, action, { prNumber, error: 'It is closed' })
  }
  if (pr.mergeable === false || pr.rebaseable === false) {
    return { status: 'conflict' }
  }
  return { status: 'not_ready', reason }
}

/** The commit a pull request was merged as, or null when it isn't merged. */
export const readMergedSha = async (
  projectId: string,
  prNumber: number
): Promise<string | null> => {
  const repo = await getClientRepo(projectId)
  const { merged, merge_commit_sha: sha } = await readPullRequest(
    repo,
    prNumber
  )
  return merged ? sha : null
}

const deleteBranch = async (
  repo: ClientRepo,
  branch: string
): Promise<void> => {
  const res = await sendToRepo(repo, `/git/refs/${refPath(branch)}`, 'DELETE')
  if (res.ok || res.status === 404) return
  const body = await res.text()
  // GitHub's answer for a branch that is already gone
  if (res.status === 422 && body.includes('Reference does not exist')) return
  failRequest(repo, 'delete branch', { status: res.status, body })
}

/** Closes a pull request if it is still open, and deletes its branch. Safe to repeat. */
export const closePullRequest = async (
  projectId: string,
  prNumber: number
): Promise<void> => {
  const repo = await getClientRepo(projectId)
  const { state, head, base } = await readPullRequest(repo, prNumber)
  const isOwnBranch = head.repo?.full_name === base.repo.full_name

  if (isOwnBranch && head.ref === base.repo.default_branch) {
    throw new GraphQLError("The default branch can't be deleted", {
      extensions: { code: 'GITHUB_BRANCH_REFUSED' },
    })
  }

  if (state === 'open') {
    const res = await sendToRepo(repo, `/pulls/${prNumber}`, 'PATCH', {
      state: 'closed',
    })
    if (!res.ok) return failResponse(repo, 'close pull request', res)
  }

  // A branch in a fork isn't ours to delete
  if (isOwnBranch) await deleteBranch(repo, head.ref)
}

// Every branch made by createContentBranch for the site editor starts with this
export const CONTENT_BRANCH_PREFIX = 'content/'

/** Deletes an edit's branch that has no known pull request. Safe to repeat. */
export const deleteContentBranch = async (
  projectId: string,
  branch: string
): Promise<void> => {
  if (!branch.startsWith(CONTENT_BRANCH_PREFIX)) {
    throw new GraphQLError('Only content branches can be deleted', {
      extensions: { code: 'GITHUB_BRANCH_REFUSED' },
    })
  }
  await deleteBranch(await getClientRepo(projectId), branch)
}

const DEPLOY_STATES: Record<string, DeployState> = {
  success: 'success',
  failure: 'failure',
  error: 'failure',
}

const deploymentListSchema = z.array(
  z.object({ id: z.number(), environment: z.string() })
)

type Deployment = z.infer<typeof deploymentListSchema>[number]

/**
 * The newest deployment of each Vercel project, from a list that is newest first.
 * Vercel names environments "Preview" and "Production", with the project added
 * when a repo has several. The project named after the repo is the site, as
 * provisioning creates it; without that one, they all count. Other environments,
 * such as github-pages, are not the site.
 */
const newestPerProject = (
  deployments: Deployment[],
  kind: 'preview' | 'production',
  repoName: string
): Deployment[] => {
  const matches = deployments.filter(({ environment }) =>
    new RegExp(`^${kind}\\b`, 'i').test(environment)
  )
  const own = matches.find(
    ({ environment }) =>
      environment.replace(/^\w+\s*[–—-]\s*/, '').toLowerCase() ===
      repoName.toLowerCase()
  )
  if (own) return [own]

  const newest = new Map<string, Deployment>()
  for (const deployment of matches) {
    if (!newest.has(deployment.environment)) {
      newest.set(deployment.environment, deployment)
    }
  }
  return [...newest.values()]
}

type DeploymentStatus = { state: BuildState; url: string | null }

const readDeploymentStatus = async (
  repo: ClientRepo,
  id: number
): Promise<DeploymentStatus> => {
  // Newest first
  const statuses = await readFromRepo(
    repo,
    'read deployment status',
    `/deployments/${id}/statuses?per_page=${PAGE_SIZE}`,
    z.array(
      z.object({ state: z.string(), environment_url: z.string().nullish() })
    )
  )
  const [latest] = statuses
  // GitHub marks a deployment inactive once a newer one replaces it, but Vercel also uses
  // it for a build that was cancelled and never went live
  if (latest?.state === 'inactive') {
    const live = statuses.find(({ state }) => state === 'success')
    if (!live) return { state: 'cancelled', url: null }
    return {
      state: 'success',
      url: latest.environment_url || live.environment_url || null,
    }
  }
  return {
    state: DEPLOY_STATES[latest?.state ?? ''] ?? 'pending',
    url: latest?.environment_url || null,
  }
}

const readProductionState = async (
  repo: ClientRepo,
  { id, environment }: Deployment
): Promise<DeployState> => {
  const { state } = await readDeploymentStatus(repo, id)
  if (state !== 'cancelled') return state

  const latest = await readFromRepo(
    repo,
    'list deployments',
    `/deployments?environment=${encodeURIComponent(environment)}&per_page=10`,
    deploymentListSchema
  )
  const newer = await Promise.all(
    latest
      .filter((other) => other.id > id)
      .map((other) => readDeploymentStatus(repo, other.id))
  )
  return successorState(newer.map((status) => status.state))
}

/**
 * Reads how a commit was deployed: its preview URL, once ready, and its
 * production state. Asks Vercel when GitHub has no deployment for the commit.
 */
export const readCommitDeployment = async (
  projectId: string,
  commitSha: string
): Promise<CommitDeployment> => {
  const repo = await getClientRepo(projectId)
  const deployments = await readFromRepo(
    repo,
    'list deployments',
    `/deployments?sha=${encodeURIComponent(commitSha)}&per_page=${PAGE_SIZE}`,
    deploymentListSchema
  )

  const previews = newestPerProject(deployments, 'preview', repo.name)
  const productions = newestPerProject(deployments, 'production', repo.name)
  if (previews.length === 0 && productions.length === 0) {
    // Normal right after a push. The token is optional, so there may be nobody else to ask.
    if (!Env.VERCEL_TOKEN) return { previewUrl: null, production: 'none' }
    return readVercelDeployment(repo.name, commitSha)
  }

  const [previewStatuses, productionStates] = await Promise.all([
    Promise.all(previews.map(({ id }) => readDeploymentStatus(repo, id))),
    Promise.all(
      productions.map((deployment) => readProductionState(repo, deployment))
    ),
  ])
  const isPreviewReady = previewStatuses.every(
    ({ state }) => state === 'success'
  )
  return {
    previewUrl: isPreviewReady ? (previewStatuses[0]?.url ?? null) : null,
    production: combineDeployStates(productionStates),
  }
}
