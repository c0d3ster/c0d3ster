import { GraphQLError } from 'graphql'
import { beforeEach, describe, expect, it } from 'vitest'

import { SiteEditorResolver } from '@/graphql/resolvers/SiteEditorResolver'
import { SiteEditSource, SiteEditStatus } from '@/graphql/schema'
import { createMockUser } from '@/tests/mocks/auth'
import {
  createMockSiteEditorService,
  createMockUserService,
} from '@/tests/mocks/services'

const edit = {
  id: 'edit-1',
  projectId: 'project-1',
  createdBy: 'user-1',
  source: SiteEditSource.Manual,
  status: SiteEditStatus.Published,
  changes: [],
  prNumber: 7,
  mergedSha: null,
  error: null,
  publishStartedAt: new Date('2026-12-31T10:00:00Z'),
  publishedAt: null,
  createdAt: new Date('2026-12-31T09:00:00Z'),
  updatedAt: new Date('2026-12-31T10:00:00Z'),
}

describe('SiteEditorResolver', () => {
  let resolver: SiteEditorResolver
  let siteEditorService: ReturnType<typeof createMockSiteEditorService>
  let userService: ReturnType<typeof createMockUserService>
  const user = createMockUser()

  beforeEach(() => {
    siteEditorService = createMockSiteEditorService()
    userService = createMockUserService()
    userService.getCurrentUserWithAuth.mockResolvedValue(user)
    resolver = new SiteEditorResolver(
      siteEditorService as never,
      userService as never
    )
  })

  it('maps an edit to its GraphQL type', async () => {
    siteEditorService.getEdit.mockResolvedValue(edit)

    await expect(resolver.siteEdit('edit-1')).resolves.toMatchObject({
      prNumber: 7,
      mergedSha: undefined,
      publishStartedAt: '2026-12-31T10:00:00.000Z',
      publishedAt: undefined,
    })
    expect(siteEditorService.getEdit).toHaveBeenCalledWith('edit-1', user)
  })

  it('returns no manifest or setup when the plan has none', async () => {
    siteEditorService.getSiteEditor.mockResolvedValue({
      access: { canOpen: false },
      manifest: null,
      draft: edit,
      staleSlotIds: [],
    })

    const editor = await resolver.siteEditor('project-1')

    expect(editor.manifest).toBeUndefined()
    expect(editor.setup).toBeUndefined()
    expect(editor.draft?.id).toBe('edit-1')
  })

  it.each([
    ['siteEditor', () => resolver.siteEditor('p')],
    ['siteEdit', () => resolver.siteEdit('e')],
    ['siteEdits', () => resolver.siteEdits('p')],
    ['saveSiteDraft', () => resolver.saveSiteDraft('p', [], 'sha-1')],
    ['publishSiteEdit', () => resolver.publishSiteEdit('e')],
    ['discardSiteEdit', () => resolver.discardSiteEdit('e')],
    ['revertSiteEdit', () => resolver.revertSiteEdit('e')],
  ])('%s needs a signed-in user', async (_, call) => {
    userService.getCurrentUserWithAuth.mockRejectedValue(
      new GraphQLError('Unauthorized')
    )

    await expect(call()).rejects.toThrow('Unauthorized')

    Object.values(siteEditorService).forEach((method) =>
      expect(method).not.toHaveBeenCalled()
    )
  })
})
