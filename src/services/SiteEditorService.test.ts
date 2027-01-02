// @vitest-environment node
import { PGlite } from '@electric-sql/pglite'
import { generateDrizzleJson, generateMigration } from 'drizzle-kit/api'
import { eq } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/pglite'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { SiteEditRecord } from '@/models'

import { sendSiteEditFailedEmail } from '@/emails'
import {
  ProjectType,
  SiteEditSource,
  SiteEditStatus,
  SitePlan,
} from '@/graphql/schema'
import { db } from '@/libs/DB'
import { INDEX_VERSION } from '@/libs/siteEditor'
import * as models from '@/models'

import * as github from './GitHubService'
import { SiteEditorService } from './SiteEditorService'
import { findLiveSubscription } from './SubscriptionService'

// A real Postgres in memory, because locks and conditional updates are what is being tested
vi.unmock('drizzle-orm')
vi.mock('@/libs/DB', async () => {
  const schema = await import('@/models')
  return { db: drizzle(new PGlite(), { schema: schema.schemas }) }
})
vi.mock('@/libs/Env', () => ({
  Env: {
    DATABASE_URL: 'test-database-url',
    R2_MEDIA_URL: 'https://media.example.com/',
  },
}))
vi.mock('@/emails', () => ({ sendSiteEditFailedEmail: vi.fn() }))
vi.mock('./SubscriptionService', () => ({ findLiveSubscription: vi.fn() }))
vi.mock('./GitHubService', async (importOriginal) => {
  const { CONTENT_BRANCH_PREFIX, contentCommitMessage } =
    await importOriginal<typeof github>()
  return {
    CONTENT_BRANCH_PREFIX,
    contentCommitMessage,
    closePullRequest: vi.fn(),
    createContentBranch: vi.fn(),
    deleteContentBranch: vi.fn(),
    fetchRepoFiles: vi.fn(),
    listRepoFiles: vi.fn(),
    mergePullRequest: vi.fn(),
    openPullRequest: vi.fn(),
    readCommitChecks: vi.fn(),
    readCommitDeployment: vi.fn(),
    readDefaultBranchHead: vi.fn(),
    readMergedSha: vi.fn(),
  }
})

const { projects, siteEdits, siteManifests, users } = models.schemas

const PROJECT = '00000000-0000-4000-8000-000000000001'
const client = { id: '00000000-0000-4000-8000-00000000000a', role: 'client' }
const developer = {
  id: '00000000-0000-4000-8000-00000000000b',
  role: 'developer',
}
const admin = { id: '00000000-0000-4000-8000-00000000000c', role: 'admin' }
const stranger = { id: '00000000-0000-4000-8000-00000000000d', role: 'client' }

const PAGE = 'src/app/page.tsx'
const PHOTO = `https://media.example.com/sites/${PROJECT}/new.jpg`
const page = (title: string, photo = '/old.jpg'): string =>
  `export default () => (
  <main>
    <h1>${title}</h1>
    <p>Open daily</p>
    <img src="${photo}" alt="Shop" />
  </main>
)
`

const service = new SiteEditorService()

// The client repo's main branch
let head = { sha: 'sha-1', content: page('Welcome') }
const moveHead = (sha: string, content: string): void => {
  head = { sha, content }
}

const code = (value: string) => ({ extensions: { code: value } })

const setPlan = (plan: SitePlan | null): void => {
  vi.mocked(findLiveSubscription).mockResolvedValue(
    plan ? ({ plan } as never) : undefined
  )
}

const slotId = async (value: string): Promise<string> => {
  const { manifest } = await service.getSiteEditor(PROJECT, admin)
  const slot = manifest?.slots.find((candidate) => candidate.value === value)
  if (!slot) throw new Error(`No slot holds ${value}`)
  return slot.id
}

const editsWith = (status: SiteEditStatus): Promise<SiteEditRecord[]> =>
  db.select().from(siteEdits).where(eq(siteEdits.status, status))

// Saves as an editor that has just loaded the site would
const save = async (
  changes: { slotId: string; after: string }[],
  user = client
): Promise<SiteEditRecord> => {
  const [draft] = await editsWith(SiteEditStatus.Draft)
  const [manifest] = await db.select().from(siteManifests)
  return service.saveDraft(
    PROJECT,
    {
      changes,
      commitSha: manifest?.commitSha ?? head.sha,
      draftUpdatedAt: draft?.updatedAt.toISOString(),
    },
    user
  )
}

const saveTitle = async (
  after = 'Hello',
  user = client
): Promise<SiteEditRecord> =>
  save([{ slotId: await slotId('Welcome'), after }], user)

const startPublish = async (): Promise<SiteEditRecord> =>
  service.publishEdit((await saveTitle()).id, client)

const setEdit = async (
  id: string,
  values: Partial<SiteEditRecord>
): Promise<void> => {
  await db.update(siteEdits).set(values).where(eq(siteEdits.id, id))
}

const minutesAgo = (minutes: number): Date =>
  new Date(Date.now() - minutes * 60_000)

// Publishes the title change all the way, leaving the repo with the new content
const publishTitle = async (): Promise<SiteEditRecord> => {
  const { id } = await startPublish()
  vi.mocked(github.readCommitDeployment).mockResolvedValue({
    previewUrl: null,
    production: 'success',
  })
  await service.getEdit(id, client)
  const edit = await service.getEdit(id, client)
  moveHead('sha-2', page('Hello'))
  return edit
}

beforeAll(async () => {
  const statements = await generateMigration(
    generateDrizzleJson({}),
    generateDrizzleJson({ ...models })
  )
  for (const statement of statements) await db.execute(statement)

  await db.insert(users).values(
    [client, developer, admin, stranger].map(({ id, role }) => ({
      id,
      clerkId: id,
      email: `${id}@example.com`,
      role: role as never,
    }))
  )
  await db.insert(projects).values({
    id: PROJECT,
    clientId: client.id,
    developerId: developer.id,
    projectName: 'Acme',
    description: 'A shop',
    projectType: ProjectType.Website,
    repositoryUrl: 'https://github.com/c0d3ster/acme',
  })
}, 60_000)

beforeEach(async () => {
  await db.delete(siteEdits)
  await db.delete(siteManifests)
  moveHead('sha-1', page('Welcome'))
  setPlan(SitePlan.Maintained)

  vi.mocked(github.readDefaultBranchHead).mockImplementation(async () => ({
    branch: 'main',
    sha: head.sha,
  }))
  vi.mocked(github.listRepoFiles).mockResolvedValue([
    { path: PAGE, sha: 'blob' },
  ])
  vi.mocked(github.fetchRepoFiles).mockImplementation(
    async () => new Map([[PAGE, head.content]])
  )
  vi.mocked(github.createContentBranch).mockResolvedValue('head-sha')
  vi.mocked(github.openPullRequest).mockResolvedValue({ number: 7, url: '' })
  vi.mocked(github.readCommitChecks).mockResolvedValue({
    state: 'success',
    failed: [],
  })
  vi.mocked(github.mergePullRequest).mockResolvedValue({
    status: 'merged',
    sha: 'merged-sha',
  })
  vi.mocked(github.readCommitDeployment).mockResolvedValue({
    previewUrl: null,
    production: 'pending',
  })
  vi.mocked(github.readMergedSha).mockResolvedValue(null)
  vi.mocked(github.closePullRequest).mockResolvedValue()
  vi.mocked(github.deleteContentBranch).mockResolvedValue()
  vi.mocked(sendSiteEditFailedEmail).mockResolvedValue({ success: true })
})

describe('access', () => {
  it.each([
    ['a stranger', stranger],
    ['the assigned developer', developer],
  ])('refuses %s everywhere', async (_, user) => {
    const { id } = await saveTitle()

    const calls = [
      service.getSiteEditor(PROJECT, user),
      save([], user),
      service.publishEdit(id, user),
      service.getEdit(id, user),
      service.discardEdit(id, user),
      service.revertEdit(id, user),
      service.getEdits(PROJECT, user),
    ]
    for (const call of calls) {
      await expect(call).rejects.toMatchObject(code('FORBIDDEN'))
    }
  })

  it('shows nothing of the site without a plan', async () => {
    setPlan(null)

    const editor = await service.getSiteEditor(PROJECT, client)

    expect(editor.access.canOpen).toBe(false)
    expect(editor.manifest).toBeNull()
    expect(github.readDefaultBranchHead).not.toHaveBeenCalled()
    await expect(service.getEdits(PROJECT, client)).rejects.toMatchObject(
      code('FORBIDDEN')
    )
  })

  it('lets Hosted look but not save', async () => {
    setPlan(SitePlan.Hosted)

    const { manifest } = await service.getSiteEditor(PROJECT, client)

    expect(manifest?.slots.length).toBeGreaterThan(0)
    await expect(saveTitle()).rejects.toMatchObject(code('FORBIDDEN'))
  })

  it.each([SitePlan.Maintained, SitePlan.Managed])(
    'lets %s save and publish',
    async (plan) => {
      setPlan(plan)

      await expect(startPublish()).resolves.toMatchObject({
        status: SiteEditStatus.Publishing,
      })
    }
  )

  it('lets an admin save and publish without a plan', async () => {
    setPlan(null)

    const { id } = await saveTitle('Hello', admin)

    await expect(service.publishEdit(id, admin)).resolves.toMatchObject({
      status: SiteEditStatus.Publishing,
    })
  })

  it('checks the plan again on publish, but still allows discarding', async () => {
    const { id } = await saveTitle()
    setPlan(null)

    await expect(service.publishEdit(id, client)).rejects.toMatchObject(
      code('FORBIDDEN')
    )

    const { draft } = await service.getSiteEditor(PROJECT, client)

    expect(draft?.id).toBe(id)
    await expect(service.discardEdit(id, client)).resolves.toMatchObject({
      status: SiteEditStatus.Discarded,
    })
  })

  it('refuses to undo after a downgrade', async () => {
    const { id } = await publishTitle()
    setPlan(SitePlan.Hosted)

    await expect(service.revertEdit(id, client)).rejects.toMatchObject(
      code('FORBIDDEN')
    )
  })
})

describe('manifest', () => {
  it('is indexed again only when the branch moved', async () => {
    await service.getSiteEditor(PROJECT, client)
    await service.getSiteEditor(PROJECT, client)

    expect(github.fetchRepoFiles).toHaveBeenCalledTimes(1)

    moveHead('sha-2', page('Changed'))
    const { manifest } = await service.getSiteEditor(PROJECT, client)

    expect(github.fetchRepoFiles).toHaveBeenCalledTimes(2)
    expect(manifest?.commitSha).toBe('sha-2')
    expect(manifest?.slots.map(({ value }) => value)).toContain('Changed')
    await expect(db.select().from(siteManifests)).resolves.toHaveLength(1)
  })
})

describe('saved index', () => {
  it.each([
    { indexVersion: 0, mediaHost: 'media.example.com' },
    { indexVersion: INDEX_VERSION, mediaHost: 'old.example.com' },
  ])('is built again when it was made with %o', async (builtWith) => {
    await service.getSiteEditor(PROJECT, client)
    const [saved] = await db.select().from(siteManifests)
    if (!saved) throw new Error('No manifest was saved')
    await db
      .update(siteManifests)
      .set({ setup: { ...saved.setup, ...builtWith } })

    await service.getSiteEditor(PROJECT, client)

    expect(github.fetchRepoFiles).toHaveBeenCalledTimes(2)
  })
})

describe('saveDraft', () => {
  it('keeps one draft and replaces its changes', async () => {
    const first = await saveTitle('Hello')
    const second = await saveTitle('Hi')

    expect(second.id).toBe(first.id)
    expect(second.changes).toEqual([
      expect.objectContaining({ kind: 'text', before: 'Welcome', after: 'Hi' }),
    ])
  })

  it('refuses a slot that is not on the site', async () => {
    await expect(save([{ slotId: 'nope', after: 'Hi' }])).rejects.toMatchObject(
      code('SITE_EDIT_STALE')
    )
  })

  it('refuses the same slot twice, and text that cannot be used', async () => {
    const id = await slotId('Welcome')

    await expect(
      save([
        { slotId: id, after: 'A' },
        { slotId: id, after: 'B' },
      ])
    ).rejects.toMatchObject(code('BAD_USER_INPUT'))
    await expect(saveTitle('  ')).rejects.toMatchObject(code('BAD_USER_INPUT'))
  })

  it('drops a change back to the original', async () => {
    await expect(saveTitle('Welcome')).resolves.toMatchObject({ changes: [] })
  })

  it("accepts a photo from the project's own media folder", async () => {
    const id = await slotId('/old.jpg')

    const draft = await save([{ slotId: id, after: PHOTO }])

    expect(draft.changes[0]).toMatchObject({ kind: 'image', after: PHOTO })
  })

  it.each([
    'https://evil.example.com/a.jpg',
    'https://media.example.com/sites/another-project/a.jpg',
    `https://media.example.com/sites/${PROJECT}/../another-project/a.jpg`,
    `https://media.example.com/sites/${PROJECT}/%2e%2e/a.jpg`,
    `https://media.example.com/sites/${PROJECT}/`,
    `https://media.example.com.evil.com/sites/${PROJECT}/a.jpg`,
  ])('refuses the photo %s', async (after) => {
    const id = await slotId('/old.jpg')

    await expect(save([{ slotId: id, after }])).rejects.toMatchObject(
      code('BAD_USER_INPUT')
    )
  })
})

describe('saving from an outdated editor', () => {
  const twins = (first: string, second: string): string =>
    page(first).replace('Open daily', second)

  it('refuses a change made on an older index', async () => {
    moveHead('sha-1', twins('Welcome', 'Welcome'))
    const id = await slotId('Welcome')
    moveHead('sha-2', twins('Welcome', 'Welcome').replace('<h1>', '<h1 >'))
    await service.getSiteEditor(PROJECT, client)

    await expect(
      service.saveDraft(
        PROJECT,
        { changes: [{ slotId: id, after: 'Hi' }], commitSha: 'sha-1' },
        client
      )
    ).rejects.toMatchObject(code('SITE_EDIT_STALE'))
  })

  it('does not erase changes saved from another tab', async () => {
    const { updatedAt } = await saveTitle('Hello')
    const changes = [{ slotId: await slotId('Open daily'), after: 'Closed' }]
    const saveOver = (draftUpdatedAt?: string): Promise<SiteEditRecord> =>
      service.saveDraft(
        PROJECT,
        { changes, commitSha: 'sha-1', draftUpdatedAt },
        client
      )
    const refused = code('SITE_EDIT_DRAFT_CHANGED')

    await expect(saveOver()).rejects.toMatchObject(refused)
    await expect(saveOver(minutesAgo(5).toISOString())).rejects.toMatchObject(
      refused
    )
    await expect(saveOver(updatedAt.toISOString())).resolves.toMatchObject({
      changes: [{ after: 'Closed' }],
    })
  })
})

describe('space around text', () => {
  it('is no change in JSX text', async () => {
    await expect(saveTitle(' Welcome ')).resolves.toMatchObject({
      changes: [],
    })
  })

  it('is never published as an empty commit', async () => {
    const { id, changes } = await saveTitle()
    await setEdit(id, {
      changes: changes.map((change) => ({ ...change, after: 'Welcome ' })),
    })

    await expect(service.publishEdit(id, client)).rejects.toMatchObject(
      code('BAD_USER_INPUT')
    )
    expect(github.createContentBranch).not.toHaveBeenCalled()
  })
})

describe('stale drafts', () => {
  it('returns stale changes, keeps them on save and refuses to publish', async () => {
    const draft = await saveTitle()
    moveHead('sha-2', page('Rewritten'))

    const editor = await service.getSiteEditor(PROJECT, client)
    const [stale] = draft.changes

    expect(editor.draft?.changes).toHaveLength(1)
    expect(editor.staleSlotIds).toEqual([stale?.slotId])

    const saved = await save([
      { slotId: stale?.slotId ?? '', after: 'Hello' },
      { slotId: await slotId('Open daily'), after: 'Closed' },
    ])

    expect(saved.changes).toHaveLength(2)
    await expect(service.publishEdit(draft.id, client)).rejects.toMatchObject(
      code('SITE_EDIT_STALE')
    )
    await expect(editsWith(SiteEditStatus.Draft)).resolves.toHaveLength(1)
  })

  it('still publishes when only other text changed', async () => {
    const { id } = await saveTitle()
    moveHead('sha-2', page('Welcome').replace('Open daily', 'Open late'))

    await expect(service.publishEdit(id, client)).resolves.toMatchObject({
      status: SiteEditStatus.Publishing,
      baseSha: 'sha-2',
    })
  })
})

describe('publishing', () => {
  it('sends the edited files and saves the commit that may be merged', async () => {
    const edit = await startPublish()

    expect(edit).toMatchObject({
      status: SiteEditStatus.Publishing,
      baseSha: 'sha-1',
      headSha: 'head-sha',
      prNumber: 7,
      branch: `content/site-edit-${edit.id}`,
    })
    expect(github.createContentBranch).toHaveBeenCalledWith(PROJECT, {
      branch: edit.branch,
      baseSha: 'sha-1',
      files: [{ path: PAGE, content: page('Hello') }],
      isUndo: false,
    })
    expect(vi.mocked(github.openPullRequest).mock.calls[0]?.[1]).toMatchObject({
      base: 'main',
      title: 'chore(content): update 1 file',
    })
  })

  it('refuses an empty draft and an edit that is not a draft', async () => {
    const empty = await save([])

    await expect(service.publishEdit(empty.id, client)).rejects.toMatchObject(
      code('BAD_USER_INPUT')
    )

    await service.discardEdit(empty.id, client)

    await expect(service.publishEdit(empty.id, client)).rejects.toMatchObject(
      code('SITE_EDIT_NOT_DRAFT')
    )
  })

  it('refuses to save, publish or undo while publishing', async () => {
    const { id: publishedId } = await publishTitle()
    const draft = await save([{ slotId: await slotId('Hello'), after: 'Hey' }])
    await service.publishEdit(draft.id, client)
    const blocked = code('SITE_EDIT_PUBLISHING')
    const [queued] = await db
      .insert(siteEdits)
      .values({
        projectId: PROJECT,
        createdBy: client.id,
        source: SiteEditSource.Manual,
        changes: draft.changes,
      })
      .returning()

    await expect(save([])).rejects.toMatchObject(blocked)
    await expect(
      service.publishEdit(queued?.id ?? '', client)
    ).rejects.toMatchObject(blocked)
    await expect(service.revertEdit(publishedId, client)).rejects.toMatchObject(
      blocked
    )
  })

  it('starts once when published from two tabs', async () => {
    const { id } = await saveTitle()

    const results = await Promise.allSettled([
      service.publishEdit(id, client),
      service.publishEdit(id, client),
    ])

    expect(results.map(({ status }) => status).sort()).toEqual([
      'fulfilled',
      'rejected',
    ])
    expect(github.createContentBranch).toHaveBeenCalledTimes(1)
  })

  it('fails and restores the draft when GitHub refuses the change', async () => {
    vi.mocked(github.openPullRequest).mockRejectedValue(new Error('no access'))

    const edit = await startPublish()

    expect(edit.status).toBe(SiteEditStatus.Failed)
    expect(edit.error).toBe('The change could not be sent to GitHub')
    expect(vi.mocked(sendSiteEditFailedEmail).mock.calls[0]?.[0].reason).toBe(
      'The change could not be sent to GitHub: no access'
    )
    expect(github.deleteContentBranch).toHaveBeenCalledWith(
      PROJECT,
      edit.branch
    )
    expect(sendSiteEditFailedEmail).toHaveBeenCalledTimes(1)
    await expect(editsWith(SiteEditStatus.Draft)).resolves.toHaveLength(1)
  })
})

describe('daily cap', () => {
  const addAttempts = async (
    total: number,
    publishStartedAt: Date
  ): Promise<void> => {
    const statuses = [SiteEditStatus.Published, SiteEditStatus.Failed]
    const sources = [SiteEditSource.Manual, SiteEditSource.Revert]
    await db.insert(siteEdits).values(
      Array.from({ length: total }, (_, index) => ({
        projectId: PROJECT,
        createdBy: client.id,
        source: sources[index % 2] ?? SiteEditSource.Manual,
        status: statuses[index % 2],
        publishStartedAt,
      }))
    )
  }

  it('refuses the eleventh publish and undo, and keeps the draft', async () => {
    const { id: publishedId } = await publishTitle()
    const { id } = await save([{ slotId: await slotId('Hello'), after: 'Hey' }])
    await addAttempts(9, minutesAgo(23 * 60))

    await expect(service.publishEdit(id, client)).rejects.toMatchObject(
      code('SITE_EDIT_DAILY_LIMIT')
    )
    await expect(service.revertEdit(publishedId, client)).rejects.toMatchObject(
      code('SITE_EDIT_DAILY_LIMIT')
    )
    await expect(editsWith(SiteEditStatus.Draft)).resolves.toHaveLength(1)
  })

  it('forgets publishes after 24 hours', async () => {
    await addAttempts(10, minutesAgo(24 * 60 + 1))

    await expect(startPublish()).resolves.toMatchObject({
      status: SiteEditStatus.Publishing,
    })
  })
})

describe('following a publish', () => {
  it('waits for checks, merges, then waits for the deploy', async () => {
    const { id } = await startPublish()
    vi.mocked(github.readCommitChecks).mockResolvedValueOnce({
      state: 'pending',
      failed: [],
    })

    await expect(service.getEdit(id, client)).resolves.toMatchObject({
      mergedSha: null,
    })
    expect(github.mergePullRequest).not.toHaveBeenCalled()

    await expect(service.getEdit(id, client)).resolves.toMatchObject({
      status: SiteEditStatus.Publishing,
      mergedSha: 'merged-sha',
    })
    expect(github.mergePullRequest).toHaveBeenCalledWith(PROJECT, 7, 'head-sha')

    await expect(service.getEdit(id, client)).resolves.toMatchObject({
      status: SiteEditStatus.Publishing,
    })
    expect(github.readCommitDeployment).toHaveBeenCalledWith(
      PROJECT,
      'merged-sha'
    )

    vi.mocked(github.readCommitDeployment).mockResolvedValue({
      previewUrl: null,
      production: 'success',
    })
    const live = await service.getEdit(id, client)

    expect(live.status).toBe(SiteEditStatus.Published)
    expect(live.publishedAt).toBeInstanceOf(Date)
    expect(github.mergePullRequest).toHaveBeenCalledTimes(1)
    expect(sendSiteEditFailedEmail).not.toHaveBeenCalled()
    await expect(editsWith(SiteEditStatus.Draft)).resolves.toHaveLength(0)
  })

  it('finishes after a downgrade', async () => {
    const { id } = await startPublish()
    setPlan(null)

    await expect(service.getEdit(id, client)).resolves.toMatchObject({
      mergedSha: 'merged-sha',
    })
  })

  it.each([
    [
      'a failed check',
      () =>
        vi.mocked(github.readCommitChecks).mockResolvedValue({
          state: 'failure',
          failed: ['build', 'test'],
        }),
      'build, test',
    ],
    [
      'a conflict',
      () =>
        vi
          .mocked(github.mergePullRequest)
          .mockResolvedValue({ status: 'conflict' }),
      'conflicts',
    ],
    [
      'a changed branch',
      () =>
        vi
          .mocked(github.mergePullRequest)
          .mockResolvedValue({ status: 'head_changed' }),
      'branch changed',
    ],
  ])('fails on %s and reopens the draft', async (_, arrange, reason) => {
    const { id } = await startPublish()
    arrange()

    const failed = await service.getEdit(id, client)

    expect(failed).toMatchObject({
      status: SiteEditStatus.Failed,
      mergedSha: null,
    })
    expect(failed.error).toContain(reason)
    expect(github.closePullRequest).toHaveBeenCalledWith(PROJECT, 7)
    expect(sendSiteEditFailedEmail).toHaveBeenCalledWith({
      projectName: 'Acme',
      reason: failed.error,
      isMerged: false,
      editId: id,
      pullRequestUrl: 'https://github.com/c0d3ster/acme/pull/7',
    })

    const { draft, latestFailed, inProgress } = await service.getSiteEditor(
      PROJECT,
      client
    )

    expect(draft?.changes).toEqual([
      expect.objectContaining({ before: 'Welcome', after: 'Hello' }),
    ])
    expect(draft?.publishStartedAt).toBeNull()
    expect(latestFailed?.id).toBe(id)
    expect(inProgress).toBeUndefined()
  })

  it('merges once and emails once from two tabs', async () => {
    const { id } = await startPublish()
    await Promise.all([service.getEdit(id, client), service.getEdit(id, admin)])

    expect(github.mergePullRequest).toHaveBeenCalledTimes(1)

    vi.mocked(github.readCommitDeployment).mockResolvedValue({
      previewUrl: null,
      production: 'failure',
    })
    const both = await Promise.all([
      service.getEdit(id, client),
      service.getEdit(id, admin),
    ])

    expect(both.map(({ status }) => status)).toEqual([
      SiteEditStatus.Failed,
      SiteEditStatus.Failed,
    ])
    expect(sendSiteEditFailedEmail).toHaveBeenCalledTimes(1)
  })

  it('keeps the merged commit and restores nothing when the deploy fails', async () => {
    const { id } = await startPublish()
    await service.getEdit(id, client)
    vi.mocked(github.readCommitDeployment).mockResolvedValue({
      previewUrl: null,
      production: 'failure',
    })

    await expect(service.getEdit(id, client)).resolves.toMatchObject({
      status: SiteEditStatus.Failed,
      mergedSha: 'merged-sha',
    })
    expect(vi.mocked(sendSiteEditFailedEmail).mock.calls[0]?.[0].isMerged).toBe(
      true
    )
    await expect(editsWith(SiteEditStatus.Draft)).resolves.toHaveLength(0)
  })

  it('times out after 30 minutes instead of merging late', async () => {
    const { id } = await startPublish()
    await setEdit(id, { publishStartedAt: minutesAgo(31) })

    const failed = await service.getEdit(id, client)

    expect(failed.status).toBe(SiteEditStatus.Failed)
    expect(failed.error).toContain('30 minutes')
    expect(github.mergePullRequest).not.toHaveBeenCalled()
    await expect(editsWith(SiteEditStatus.Draft)).resolves.toHaveLength(1)
  })

  it('times out when the pull request was never saved', async () => {
    const { id, branch } = await startPublish()
    await setEdit(id, {
      publishStartedAt: minutesAgo(31),
      prNumber: null,
      headSha: null,
    })

    await expect(service.getEdit(id, client)).resolves.toMatchObject({
      status: SiteEditStatus.Failed,
    })
    expect(github.deleteContentBranch).toHaveBeenCalledWith(PROJECT, branch)
  })

  it('times out after the merge without restoring the draft', async () => {
    const { id } = await startPublish()
    await service.getEdit(id, client)
    await setEdit(id, { publishStartedAt: minutesAgo(31) })

    const failed = await service.getEdit(id, client)

    expect(failed).toMatchObject({
      status: SiteEditStatus.Failed,
      mergedSha: 'merged-sha',
    })
    await expect(editsWith(SiteEditStatus.Draft)).resolves.toHaveLength(0)
  })

  it('is published when the site went live while no tab was open', async () => {
    const { id } = await startPublish()
    await service.getEdit(id, client)
    await setEdit(id, { publishStartedAt: minutesAgo(120) })
    vi.mocked(github.readCommitDeployment).mockResolvedValue({
      previewUrl: null,
      production: 'success',
    })

    await expect(service.getEdit(id, client)).resolves.toMatchObject({
      status: SiteEditStatus.Published,
    })
  })

  it('recovers a merge that was never saved', async () => {
    const { id } = await startPublish()
    await setEdit(id, { publishStartedAt: minutesAgo(31) })
    vi.mocked(github.readMergedSha).mockResolvedValue('merged-sha')

    await expect(service.getEdit(id, client)).resolves.toMatchObject({
      status: SiteEditStatus.Publishing,
      mergedSha: 'merged-sha',
    })
  })

  it('keeps waiting while GitHub errors, and gives up a day later', async () => {
    const { id } = await startPublish()
    vi.mocked(github.readCommitChecks).mockRejectedValue(new Error('502'))
    vi.mocked(github.readMergedSha).mockRejectedValue(new Error('502'))

    await expect(service.getEdit(id, client)).resolves.toMatchObject({
      status: SiteEditStatus.Publishing,
    })

    await setEdit(id, { publishStartedAt: minutesAgo(31) })

    await expect(service.getEdit(id, client)).resolves.toMatchObject({
      status: SiteEditStatus.Publishing,
    })
    expect(sendSiteEditFailedEmail).not.toHaveBeenCalled()

    await setEdit(id, { publishStartedAt: minutesAgo(24 * 60 + 1) })

    await expect(service.getEdit(id, client)).resolves.toMatchObject({
      status: SiteEditStatus.Failed,
    })
  })

  it('queries and merges without holding a transaction', async () => {
    const { id } = await startPublish()
    // A query here would never return if a transaction were open
    vi.mocked(github.mergePullRequest).mockImplementation(async () => {
      await db.select().from(projects)
      return { status: 'merged', sha: 'merged-sha' }
    })

    await expect(service.getEdit(id, client)).resolves.toMatchObject({
      mergedSha: 'merged-sha',
    })
  })

  it('takes over from a poll that never let go', async () => {
    const { id } = await startPublish()
    await setEdit(id, { updatedAt: new Date(Date.now() + 60_000) })

    await service.getEdit(id, client)

    expect(github.mergePullRequest).not.toHaveBeenCalled()

    await setEdit(id, { updatedAt: minutesAgo(1) })

    await expect(service.getEdit(id, client)).resolves.toMatchObject({
      mergedSha: 'merged-sha',
    })
  })

  it.each([
    ['the edit is read', (id: string) => service.getEdit(id, client)],
    ['the editor is opened', () => service.getSiteEditor(PROJECT, client)],
  ])('publishes a timed out edit that went live, when %s', async (_, look) => {
    const { id } = await startPublish()
    await service.getEdit(id, client)
    await setEdit(id, { publishStartedAt: minutesAgo(31) })
    await service.getEdit(id, client)
    vi.mocked(github.readCommitDeployment).mockResolvedValue({
      previewUrl: null,
      production: 'success',
    })

    await look(id)

    const [live] = await editsWith(SiteEditStatus.Published)

    expect(live).toMatchObject({ id, error: null })
    expect(live?.publishedAt).toBeInstanceOf(Date)
    expect(sendSiteEditFailedEmail).toHaveBeenCalledTimes(1)
  })

  it('stays failed when the cleanup and the email fail', async () => {
    const { id } = await startPublish()
    vi.mocked(github.readCommitChecks).mockResolvedValue({
      state: 'failure',
      failed: ['build'],
    })
    vi.mocked(github.closePullRequest).mockRejectedValue(new Error('502'))
    vi.mocked(sendSiteEditFailedEmail).mockRejectedValue(new Error('down'))

    await expect(service.getEdit(id, client)).resolves.toMatchObject({
      status: SiteEditStatus.Failed,
    })
    await expect(editsWith(SiteEditStatus.Failed)).resolves.toHaveLength(1)
  })
})

describe('revertEdit', () => {
  it('publishes the opposite and leaves the open draft alone', async () => {
    const { id } = await publishTitle()
    const draft = await save([
      { slotId: await slotId('Open daily'), after: 'Closed' },
    ])

    const revert = await service.revertEdit(id, client)

    expect(revert).toMatchObject({
      source: SiteEditSource.Revert,
      status: SiteEditStatus.Publishing,
      changes: [{ before: 'Hello', after: 'Welcome' }],
    })
    expect(
      vi.mocked(github.createContentBranch).mock.lastCall?.[1]
    ).toMatchObject({
      isUndo: true,
      files: [{ path: PAGE, content: page('Welcome') }],
    })

    vi.mocked(github.readCommitChecks).mockResolvedValue({
      state: 'failure',
      failed: ['build'],
    })
    await service.getEdit(revert.id, client)

    const [open, ...others] = await editsWith(SiteEditStatus.Draft)

    expect(others).toEqual([])
    expect(open).toEqual(draft)
  })

  it('can bring back a photo that was not in our storage', async () => {
    const { id } = await service.publishEdit(
      (await save([{ slotId: await slotId('/old.jpg'), after: PHOTO }])).id,
      client
    )
    await setEdit(id, { status: SiteEditStatus.Published })
    moveHead('sha-2', page('Welcome', PHOTO))

    await expect(service.revertEdit(id, client)).resolves.toMatchObject({
      changes: [{ kind: 'image', after: '/old.jpg' }],
    })
  })

  it('is refused when the text changed since', async () => {
    const { id } = await publishTitle()
    moveHead('sha-3', page('Something else'))

    await expect(service.revertEdit(id, client)).rejects.toMatchObject(
      code('SITE_EDIT_STALE')
    )
  })

  it.each([SiteEditStatus.Failed, SiteEditStatus.Draft])(
    'is refused for a %s edit',
    async (status) => {
      const { id } = await publishTitle()
      await setEdit(id, { status })

      await expect(service.revertEdit(id, client)).rejects.toMatchObject(
        code('SITE_EDIT_NOT_PUBLISHED')
      )
    }
  )
})

describe('discardEdit and getEdits', () => {
  it('refuses to discard an edit that is publishing', async () => {
    const { id } = await startPublish()

    await expect(service.discardEdit(id, client)).rejects.toMatchObject(
      code('SITE_EDIT_NOT_DRAFT')
    )
  })

  it('orders by when publishing started, not when the draft opened', async () => {
    const add = async (
      createdAt: Date,
      publishStartedAt: Date
    ): Promise<string | undefined> => {
      const [edit] = await db
        .insert(siteEdits)
        .values({
          projectId: PROJECT,
          createdBy: client.id,
          source: SiteEditSource.Manual,
          status: SiteEditStatus.Failed,
          createdAt,
          publishStartedAt,
        })
        .returning()
      return edit?.id
    }
    const oldDraft = await add(minutesAgo(500), minutesAgo(1))
    const newDraft = await add(minutesAgo(100), minutesAgo(90))

    const edits = await service.getEdits(PROJECT, client)
    const { latestFailed } = await service.getSiteEditor(PROJECT, client)

    expect(edits.map(({ id }) => id)).toEqual([oldDraft, newDraft])
    expect(latestFailed?.id).toBe(oldDraft)
  })

  it('lists what was published, without drafts', async () => {
    const { id } = await publishTitle()
    await save([{ slotId: await slotId('Hello'), after: 'Hey' }])

    const edits = await service.getEdits(PROJECT, client)

    expect(edits.map((edit) => edit.id)).toEqual([id])
  })
})
