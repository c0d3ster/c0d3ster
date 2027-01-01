import type { SQL } from 'drizzle-orm'

import { and, count, desc, eq, gte, notInArray } from 'drizzle-orm'
import { GraphQLError } from 'graphql'

import type { SiteChangeInput, SiteEditorAccess } from '@/graphql/schema'
import type {
  SavedSiteChange,
  SiteEditRecord,
  SiteManifestRecord,
  SiteSlot,
  SiteSlotKind,
  UserRecord,
} from '@/models'

import { sendSiteEditFailedEmail } from '@/emails'
import { SiteEditSource, SiteEditStatus } from '@/graphql/schema'
import { db } from '@/libs/DB'
import { Env } from '@/libs/Env'
import { logger } from '@/libs/Logger'
import {
  applyChanges,
  findPublishedSlots,
  findReferencedSlot,
  indexSite,
  indexSourceFile,
  normalizeText,
  selectSourcePaths,
  toSlotRef,
} from '@/libs/siteEditor'
import { getSiteEditorAccess } from '@/libs/siteEditorAccess'
import { schemas } from '@/models'
import { isAdminRole } from '@/utils'

import {
  closePullRequest,
  CONTENT_BRANCH_PREFIX,
  contentCommitMessage,
  createContentBranch,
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
import { findLiveSubscription } from './SubscriptionService'

const { projects, siteEdits, siteManifests } = schemas

const MAX_DAILY_PUBLISHES = 10
const DAY_MS = 24 * 60 * 60 * 1000
const PUBLISH_TIMEOUT_MS = 30 * 60 * 1000
const MAX_HISTORY = 100

type Viewer = Pick<UserRecord, 'id' | 'role'>
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

// A repo's index, and the branch it was read from
type SiteSource = { branch: string; manifest: SiteManifestRecord }

type SiteEditorState = {
  access: SiteEditorAccess
  // Null when the plan can't open the editor
  manifest: SiteManifestRecord | null
  draft?: SiteEditRecord
  // Slots of draft changes that moved or vanished since they were saved
  staleSlotIds: string[]
  inProgress?: SiteEditRecord
  latestFailed?: SiteEditRecord
}

const refuse = (code: string, message: string): never => {
  throw new GraphQLError(message, { extensions: { code } })
}

const EDIT_CAPABILITY = {
  text: 'canEditText',
  image: 'canReplacePhoto',
  list: 'canEditGallery',
} satisfies Record<SiteSlotKind, keyof SiteEditorAccess>

const assertCanEdit = (
  access: SiteEditorAccess,
  kinds: SiteSlotKind[]
): void => {
  const canEdit =
    (access.canEditText || access.canReplacePhoto) &&
    kinds.every((kind) => access[EDIT_CAPABILITY[kind]])
  if (!canEdit) refuse('FORBIDDEN', 'This site plan does not include this edit')
}

const getProjectAccess = async (
  projectId: string,
  { id: userId, role }: Viewer
): Promise<SiteEditorAccess> => {
  const [project] = await db
    .select({ clientId: projects.clientId })
    .from(projects)
    .where(eq(projects.id, projectId))
  if (!project) return refuse('NOT_FOUND', 'Project not found')

  // The assigned developer is left out on purpose
  const isAdmin = isAdminRole(role)
  if (!isAdmin && project.clientId !== userId) {
    return refuse('FORBIDDEN', "You can't edit this project's site")
  }
  const subscription = await findLiveSubscription(projectId)
  return getSiteEditorAccess({ plan: subscription?.plan, isAdmin })
}

const getEditWithAccess = async (
  id: string,
  user: Viewer
): Promise<{ edit: SiteEditRecord; access: SiteEditorAccess }> => {
  const [edit] = await db.select().from(siteEdits).where(eq(siteEdits.id, id))
  if (!edit) return refuse('NOT_FOUND', 'Site edit not found')
  return { edit, access: await getProjectAccess(edit.projectId, user) }
}

const findManifest = async (
  projectId: string
): Promise<SiteManifestRecord | undefined> => {
  const [manifest] = await db
    .select()
    .from(siteManifests)
    .where(eq(siteManifests.projectId, projectId))
  return manifest
}

const findLatestEdit = async (
  projectId: string,
  status: SiteEditStatus
): Promise<SiteEditRecord | undefined> => {
  const [edit] = await db
    .select()
    .from(siteEdits)
    .where(and(eq(siteEdits.projectId, projectId), eq(siteEdits.status, status)))
    .orderBy(desc(siteEdits.createdAt))
    .limit(1)
  return edit
}

// Reads the repo again only when its default branch moved
const loadSource = async (projectId: string): Promise<SiteSource> => {
  const { branch, sha: commitSha } = await readDefaultBranchHead(projectId)
  const saved = await findManifest(projectId)
  if (saved?.commitSha === commitSha) return { branch, manifest: saved }

  const repoFiles = await listRepoFiles(projectId, commitSha)
  const paths = repoFiles.map(({ path }) => path)
  const toRead = new Set(selectSourcePaths(paths).toRead)
  const contents = await fetchRepoFiles(
    projectId,
    repoFiles.filter(({ path }) => toRead.has(path))
  )
  const { slots, setup, gaps } = indexSite({
    paths,
    contents,
    mediaHost: Env.R2_MEDIA_URL && new URL(Env.R2_MEDIA_URL).hostname,
  })
  const { droppedSlots, ...files } = gaps
  if (droppedSlots > 0 || Object.values(files).some(({ length }) => length)) {
    logger.warn('Site index is incomplete', { projectId, commitSha, gaps })
  }

  const index = { commitSha, slots, setup, indexedAt: new Date() }
  const [manifest] = await db
    .insert(siteManifests)
    .values({ projectId, ...index })
    .onConflictDoUpdate({ target: siteManifests.projectId, set: index })
    .returning()
  if (!manifest) throw new Error('Failed to save the site manifest')
  return { branch, manifest }
}

const isStale = (slots: SiteSlot[], change: SavedSiteChange): boolean =>
  findReferencedSlot(slots, change) === undefined

const TEXT_REJECTIONS = {
  empty_text: "Text can't be empty",
  control_characters: "Text has characters that can't be used",
  too_long: 'Text is too long',
}

const cleanValue = (
  projectId: string,
  kind: SiteSlotKind,
  value: string
): string => {
  if (kind === 'text') {
    const result = normalizeText(value)
    return result.ok
      ? result.text
      : refuse('BAD_USER_INPUT', TEXT_REJECTIONS[result.reason])
  }
  if (kind === 'list') {
    return refuse('BAD_USER_INPUT', "Galleries can't be edited yet")
  }

  // Only a plain file name may follow, so the address can't lead out of the project's folder
  const folder = `${Env.R2_MEDIA_URL?.replace(/\/+$/, '')}/sites/${projectId}/`
  const isOwnPhoto =
    Boolean(Env.R2_MEDIA_URL) &&
    value.startsWith(folder) &&
    /^[\w-][\w.-]*$/.test(value.slice(folder.length))
  return isOwnPhoto
    ? value
    : refuse('BAD_USER_INPUT', "Use a photo uploaded to this project's site")
}

const isFor = (id: string, status: SiteEditStatus): SQL | undefined =>
  and(eq(siteEdits.id, id), eq(siteEdits.status, status))

// Held by everything that saves a draft or starts a publish, so those run one at a time
const lockIdleProject = async (
  tx: Transaction,
  projectId: string
): Promise<void> => {
  await tx
    .select({ id: projects.id })
    .from(projects)
    .where(eq(projects.id, projectId))
    .for('update')
  const [publishing] = await tx
    .select({ id: siteEdits.id })
    .from(siteEdits)
    .where(
      and(
        eq(siteEdits.projectId, projectId),
        eq(siteEdits.status, SiteEditStatus.Publishing)
      )
    )
    .limit(1)
  if (publishing) {
    refuse('SITE_EDIT_PUBLISHING', 'Wait for the current publish to finish')
  }
}

const assertUnderDailyCap = async (
  tx: Transaction,
  projectId: string
): Promise<void> => {
  const [recent] = await tx
    .select({ total: count() })
    .from(siteEdits)
    .where(
      and(
        eq(siteEdits.projectId, projectId),
        gte(siteEdits.publishStartedAt, new Date(Date.now() - DAY_MS))
      )
    )
  if ((recent?.total ?? 0) >= MAX_DAILY_PUBLISHES) {
    refuse(
      'SITE_EDIT_DAILY_LIMIT',
      `A site can be published ${MAX_DAILY_PUBLISHES} times a day. Try again later.`
    )
  }
}

// Saved before anything is sent to GitHub, so a crash in between still says what to clean up
const publishStart = (
  id: string,
  baseSha: string
): Pick<
  SiteEditRecord,
  'status' | 'baseSha' | 'branch' | 'publishStartedAt'
> => ({
  status: SiteEditStatus.Publishing,
  baseSha,
  branch: `${CONTENT_BRANCH_PREFIX}site-edit-${id}`,
  publishStartedAt: new Date(),
})

type EditedFiles = {
  files: { path: string; content: string }[]
  changes: SavedSiteChange[]
}

const editFiles = async (
  { projectId, changes }: SiteEditRecord,
  { commitSha, slots }: SiteManifestRecord
): Promise<EditedFiles> => {
  const fileBySlot = new Map(slots.map(({ id, file }) => [id, file]))
  const changesByFile = new Map<string, SavedSiteChange[]>()
  for (const change of changes) {
    const path = fileBySlot.get(change.slotId)
    if (!path) throw new Error('A changed slot is missing from the site index')
    changesByFile.set(path, [...(changesByFile.get(path) ?? []), change])
  }

  const contents = await fetchRepoFiles(
    projectId,
    await listRepoFiles(projectId, commitSha, [...changesByFile.keys()])
  )
  const edited = [...changesByFile].map(([path, fileChanges]): EditedFiles => {
    const content = contents.get(path)
    if (content === undefined) throw new Error(`${path} could not be read`)
    const result = applyChanges({
      path,
      content,
      slots: indexSourceFile({ path, content }).slots,
      changes: fileChanges,
    })
    if (!result.ok) {
      throw new Error(`${path} could not be edited (${result.reason})`)
    }
    const published = findPublishedSlots({
      path,
      content,
      edited: result.content,
      changes: fileChanges,
    })
    return {
      files: [{ path, content: result.content }],
      changes: fileChanges.map((change) => ({
        ...change,
        published: published.get(change.slotId),
      })),
    }
  })
  return {
    files: edited.flatMap(({ files }) => files),
    changes: edited.flatMap((file) => file.changes),
  }
}

// What one look at GitHub says should happen to a publishing edit
type PublishStep =
  | { type: 'wait' }
  | { type: 'merged'; sha: string }
  | { type: 'published' }
  | { type: 'failed'; reason: string }

const WAIT: PublishStep = { type: 'wait' }

const tryMerge = async (
  { projectId, prNumber, headSha }: SiteEditRecord,
  isOverdue: boolean
): Promise<PublishStep> => {
  // The pull request is still being opened, or that was cut short and will time out
  if (!prNumber || !headSha) return WAIT

  // A merge whose result was never saved still counts, or the client would be told that
  // nothing changed
  const unlessMerged = async (step: PublishStep): Promise<PublishStep> => {
    const sha = await readMergedSha(projectId, prNumber)
    return sha ? { type: 'merged', sha } : step
  }
  const failed = (reason: string): Promise<PublishStep> =>
    unlessMerged({ type: 'failed', reason })

  if (isOverdue) return unlessMerged(WAIT)

  const checks = await readCommitChecks(projectId, headSha)
  if (checks.state === 'pending') return WAIT
  if (checks.state === 'failure') {
    return failed(`Checks failed: ${checks.failed.join(', ')}`)
  }

  const merge = await mergePullRequest(projectId, prNumber, headSha)
  switch (merge.status) {
    case 'merged':
      return { type: 'merged', sha: merge.sha }
    case 'conflict':
      return failed('The site changed in the meantime and the edit conflicts')
    case 'head_changed':
      return failed('The branch changed after it was created')
    case 'not_ready':
      return WAIT
  }
}

const checkDeploy = async (
  projectId: string,
  mergedSha: string
): Promise<PublishStep> => {
  const { production } = await readCommitDeployment(projectId, mergedSha)
  if (production === 'success') return { type: 'published' }
  return production === 'failure'
    ? { type: 'failed', reason: 'The change was merged, but the deploy failed' }
    : WAIT
}

const findNextStep = async (edit: SiteEditRecord): Promise<PublishStep> => {
  const { id, projectId, mergedSha, publishStartedAt } = edit
  const isOverdue =
    Date.now() - (publishStartedAt?.getTime() ?? 0) >= PUBLISH_TIMEOUT_MS
  try {
    const step = mergedSha
      ? await checkDeploy(projectId, mergedSha)
      : await tryMerge(edit, isOverdue)
    if (step.type !== 'wait') return step
  } catch (error) {
    // Often a passing GitHub problem, so the next poll tries again until time runs out
    logger.error('Could not check a publishing site edit', { id, error })
  }
  if (!isOverdue) return WAIT
  return {
    type: 'failed',
    reason: mergedSha
      ? 'The change was merged, but the deploy did not finish within 30 minutes'
      : 'Publishing did not finish within 30 minutes',
  }
}

const stepValues = (
  step: Exclude<PublishStep, { type: 'wait' }>
): Partial<SiteEditRecord> => {
  switch (step.type) {
    case 'merged':
      return { mergedSha: step.sha }
    case 'published':
      return { status: SiteEditStatus.Published, publishedAt: new Date() }
    case 'failed':
      return { status: SiteEditStatus.Failed, error: step.reason }
  }
}

// Saves a step on an edit whose row the transaction has locked
const saveStep = async (
  tx: Transaction,
  edit: SiteEditRecord,
  step: PublishStep
): Promise<SiteEditRecord> => {
  if (step.type === 'wait') return edit

  const [saved] = await tx
    .update(siteEdits)
    .set(stepValues(step))
    .where(isFor(edit.id, SiteEditStatus.Publishing))
    .returning()
  if (!saved) throw new Error('A locked site edit changed status')

  // An undo never came from the draft, so it has nothing to give back
  const isDraftLost =
    step.type === 'failed' &&
    !edit.mergedSha &&
    edit.source === SiteEditSource.Manual
  if (isDraftLost) {
    const { projectId, createdBy, source } = edit
    const changes = edit.changes.map(({ published: _, ...change }) => change)
    await tx
      .insert(siteEdits)
      .values({ projectId, createdBy, source, changes })
      .onConflictDoNothing()
  }
  return saved
}

// Runs once per edit, after its final status is saved. Nothing here may undo that status.
const wrapUp = async (edit: SiteEditRecord): Promise<void> => {
  const { id, projectId, prNumber, branch, mergedSha, status, error } = edit

  try {
    if (prNumber) await closePullRequest(projectId, prNumber)
    else if (branch) await deleteContentBranch(projectId, branch)
  } catch (cleanupError) {
    logger.error('Could not clean up a site edit branch', {
      id,
      error: cleanupError,
    })
  }

  if (status !== SiteEditStatus.Failed) return
  try {
    const [project] = await db
      .select({
        projectName: projects.projectName,
        repositoryUrl: projects.repositoryUrl,
      })
      .from(projects)
      .where(eq(projects.id, projectId))
    const repoUrl = project?.repositoryUrl?.replace(/(?:\.git)?\/?$/, '')
    await sendSiteEditFailedEmail({
      projectName: project?.projectName ?? projectId,
      reason: error ?? 'Unknown',
      isMerged: Boolean(mergedSha),
      editId: id,
      pullRequestUrl:
        repoUrl && prNumber ? `${repoUrl}/pull/${prNumber}` : undefined,
    })
  } catch (emailError) {
    logger.error('Could not email about a failed site edit', {
      id,
      error: emailError,
    })
  }
}

/**
 * Moves a publishing edit one step on. The row stays locked while GitHub is asked, and a second
 * caller skips a locked row, so two open tabs can't merge or email twice. Each step commits on its
 * own, which saves the merged commit before the deploy is checked.
 */
const advance = async (
  id: string,
  nextStep: (edit: SiteEditRecord) => Promise<PublishStep>,
  skipLocked = true
): Promise<SiteEditRecord | undefined> => {
  const saved = await db.transaction(async (tx) => {
    const [edit] = await tx
      .select()
      .from(siteEdits)
      .where(isFor(id, SiteEditStatus.Publishing))
      .for('update', skipLocked ? { skipLocked } : {})
    return edit && saveStep(tx, edit, await nextStep(edit))
  })
  if (saved && saved.status !== SiteEditStatus.Publishing) await wrapUp(saved)
  return saved
}

// Sends an edit that was just marked as publishing to GitHub
const sendToGitHub = async (
  edit: SiteEditRecord,
  { branch: base, manifest }: SiteSource
): Promise<SiteEditRecord> => {
  const { id, projectId, source } = edit
  const branch = edit.branch ?? ''
  const isUndo = source === SiteEditSource.Revert
  try {
    const { files, changes } = await editFiles(edit, manifest)
    const headSha = await createContentBranch(projectId, {
      branch,
      baseSha: manifest.commitSha,
      files,
      isUndo,
    })
    // No client text here: the repo's checks and release tools read it
    const { number: prNumber } = await openPullRequest(projectId, {
      branch,
      base,
      title: contentCommitMessage(files.length, isUndo),
      body: `Published from the c0d3ster site editor. It merges by itself once the checks pass.\n\nEdit ${id}`,
    })
    const [sent] = await db
      .update(siteEdits)
      .set({ headSha, prNumber, changes })
      .where(isFor(id, SiteEditStatus.Publishing))
      .returning()
    return sent ?? edit
  } catch (error) {
    logger.error('Could not send a site edit to GitHub', { id, error })
    const detail = error instanceof Error ? error.message : 'unknown error'
    const reason = `The change could not be sent to GitHub: ${detail}`
    const failed = await advance(
      id,
      async () => ({ type: 'failed', reason }),
      false
    )
    return failed ?? edit
  }
}

export class SiteEditorService {
  async getSiteEditor(
    projectId: string,
    user: Viewer
  ): Promise<SiteEditorState> {
    const access = await getProjectAccess(projectId, user)
    const manifest = access.canOpen
      ? (await loadSource(projectId)).manifest
      : null
    // Edits are returned on any plan, so a draft can be discarded after a downgrade
    const [draft, inProgress, latestFailed] = await Promise.all([
      findLatestEdit(projectId, SiteEditStatus.Draft),
      findLatestEdit(projectId, SiteEditStatus.Publishing),
      findLatestEdit(projectId, SiteEditStatus.Failed),
    ])
    const staleSlotIds =
      manifest && draft
        ? draft.changes
            .filter((change) => isStale(manifest.slots, change))
            .map(({ slotId }) => slotId)
        : []
    return {
      access,
      manifest,
      draft,
      staleSlotIds,
      inProgress,
      latestFailed,
    }
  }

  /** Replaces the changes in the project's open draft, or opens one. */
  async saveDraft(
    projectId: string,
    input: SiteChangeInput[],
    user: Viewer
  ): Promise<SiteEditRecord> {
    const access = await getProjectAccess(projectId, user)
    assertCanEdit(access, [])
    if (new Set(input.map(({ slotId }) => slotId)).size !== input.length) {
      refuse('BAD_USER_INPUT', 'Each place on the site can only change once')
    }
    // The index the client is looking at. Publishing checks against a fresh one.
    const { slots } =
      (await findManifest(projectId)) ?? (await loadSource(projectId)).manifest

    return db.transaction(async (tx) => {
      await lockIdleProject(tx, projectId)
      const isOpenDraft = and(
        eq(siteEdits.projectId, projectId),
        eq(siteEdits.status, SiteEditStatus.Draft)
      )
      const [draft] = await tx
        .select()
        .from(siteEdits)
        .where(isOpenDraft)
        .for('update')

      const changes = input.flatMap(({ slotId, after }): SavedSiteChange[] => {
        // A change that went stale is kept as it was, so it isn't lost when another is saved
        const saved = draft?.changes.find(
          (change) => change.slotId === slotId && change.after === after
        )
        if (saved) return [saved]

        const slot = slots.find(({ id }) => id === slotId)
        if (!slot) {
          return refuse(
            'SITE_EDIT_STALE',
            'This part of the site changed. Reload the editor and try again.'
          )
        }
        const change: SavedSiteChange = {
          ...toSlotRef(slots, slot),
          kind: slot.kind,
          before: slot.value,
          after: cleanValue(projectId, slot.kind, after),
        }
        return change.after === change.before ? [] : [change]
      })
      assertCanEdit(
        access,
        changes.map(({ kind }) => kind)
      )

      const [saved] = draft
        ? await tx
            .update(siteEdits)
            .set({ changes })
            .where(eq(siteEdits.id, draft.id))
            .returning()
        : await tx
            .insert(siteEdits)
            .values({
              projectId,
              createdBy: user.id,
              source: SiteEditSource.Manual,
              changes,
            })
            .returning()
      if (!saved) throw new Error('Failed to save the site draft')
      return saved
    })
  }

  async publishEdit(id: string, user: Viewer): Promise<SiteEditRecord> {
    const { edit, access } = await getEditWithAccess(id, user)
    assertCanEdit(access, [])
    if (edit.status !== SiteEditStatus.Draft) {
      refuse('SITE_EDIT_NOT_DRAFT', 'Only a draft can be published')
    }
    const source = await loadSource(edit.projectId)

    const started = await db.transaction(async (tx) => {
      await lockIdleProject(tx, edit.projectId)
      // Read again, since another tab may have saved or discarded it
      const [draft] = await tx
        .select()
        .from(siteEdits)
        .where(isFor(id, SiteEditStatus.Draft))
        .for('update')
      if (!draft) {
        return refuse('SITE_EDIT_NOT_DRAFT', 'Only a draft can be published')
      }
      if (draft.changes.length === 0) {
        refuse('BAD_USER_INPUT', 'There are no changes to publish')
      }
      assertCanEdit(
        access,
        draft.changes.map(({ kind }) => kind)
      )
      const { slots } = source.manifest
      if (draft.changes.some((change) => isStale(slots, change))) {
        refuse(
          'SITE_EDIT_STALE',
          'Part of the site changed since this draft was saved. Reload the editor to review it.'
        )
      }
      await assertUnderDailyCap(tx, edit.projectId)
      const [publishing] = await tx
        .update(siteEdits)
        .set(publishStart(id, source.manifest.commitSha))
        .where(eq(siteEdits.id, id))
        .returning()
      if (!publishing) throw new Error('Failed to start publishing')
      return publishing
    })
    return sendToGitHub(started, source)
  }

  /** Reads an edit. One that is publishing moves on each time this is called. */
  async getEdit(id: string, user: Viewer): Promise<SiteEditRecord> {
    const { edit } = await getEditWithAccess(id, user)
    if (edit.status !== SiteEditStatus.Publishing) return edit
    const advanced = await advance(id, findNextStep)
    // Another tab holds it or just finished it
    return advanced ?? (await getEditWithAccess(id, user)).edit
  }

  // Allowed on any plan, so a draft can be cleared after a downgrade
  async discardEdit(id: string, user: Viewer): Promise<SiteEditRecord> {
    await getEditWithAccess(id, user)
    const [discarded] = await db
      .update(siteEdits)
      .set({ status: SiteEditStatus.Discarded })
      .where(isFor(id, SiteEditStatus.Draft))
      .returning()
    return (
      discarded ??
      refuse('SITE_EDIT_NOT_DRAFT', 'Only a draft can be discarded')
    )
  }

  /** Publishes the opposite of a published edit, without touching the open draft. */
  async revertEdit(id: string, user: Viewer): Promise<SiteEditRecord> {
    const { edit, access } = await getEditWithAccess(id, user)
    assertCanEdit(
      access,
      edit.changes.map(({ kind }) => kind)
    )
    if (edit.status !== SiteEditStatus.Published) {
      refuse('SITE_EDIT_NOT_PUBLISHED', 'Only a published edit can be undone')
    }
    const { projectId } = edit
    const source = await loadSource(projectId)
    const { slots, commitSha } = source.manifest
    const changes = edit.changes.map(
      ({ kind, before, published }): SavedSiteChange => {
        const slot = published && findReferencedSlot(slots, published)
        // Old text that can't be written back, such as text with a tab
        const canWrite = kind !== 'text' || normalizeText(before).ok
        if (!slot || !canWrite) {
          return refuse(
            'SITE_EDIT_STALE',
            "This part of the site changed since, so the edit can't be undone"
          )
        }
        return {
          ...toSlotRef(slots, slot),
          kind,
          before: slot.value,
          after: before,
        }
      }
    )

    const started = await db.transaction(async (tx) => {
      await lockIdleProject(tx, projectId)
      await assertUnderDailyCap(tx, projectId)
      const revertId = crypto.randomUUID()
      const [publishing] = await tx
        .insert(siteEdits)
        .values({
          id: revertId,
          projectId,
          createdBy: user.id,
          source: SiteEditSource.Revert,
          changes,
          ...publishStart(revertId, commitSha),
        })
        .returning()
      if (!publishing) throw new Error('Failed to start the undo')
      return publishing
    })
    return sendToGitHub(started, source)
  }

  /** Everything that was published or tried, newest first. */
  async getEdits(projectId: string, user: Viewer): Promise<SiteEditRecord[]> {
    const access = await getProjectAccess(projectId, user)
    if (!access.canOpen) {
      refuse('FORBIDDEN', 'This project has no live site plan')
    }
    return db
      .select()
      .from(siteEdits)
      .where(
        and(
          eq(siteEdits.projectId, projectId),
          notInArray(siteEdits.status, [
            SiteEditStatus.Draft,
            SiteEditStatus.Discarded,
          ])
        )
      )
      .orderBy(desc(siteEdits.createdAt))
      .limit(MAX_HISTORY)
  }
}
