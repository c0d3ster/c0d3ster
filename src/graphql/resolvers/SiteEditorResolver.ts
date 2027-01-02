import { Arg, ID, Mutation, Query, Resolver } from 'type-graphql'

import type { SiteEditRecord } from '@/models'
import type { SiteEditorService, UserService } from '@/services'

import { SiteChangeInput, SiteEdit, SiteEditor } from '@/graphql/schema'

const toSiteEdit = ({
  prNumber,
  mergedSha,
  error,
  publishStartedAt,
  publishedAt,
  createdAt,
  updatedAt,
  ...edit
}: SiteEditRecord): SiteEdit => ({
  ...edit,
  prNumber: prNumber ?? undefined,
  mergedSha: mergedSha ?? undefined,
  error: error ?? undefined,
  publishStartedAt: publishStartedAt?.toISOString(),
  publishedAt: publishedAt?.toISOString(),
  createdAt: createdAt.toISOString(),
  updatedAt: updatedAt.toISOString(),
})

@Resolver(() => SiteEdit)
export class SiteEditorResolver {
  constructor(
    private siteEditorService: SiteEditorService,
    private userService: UserService
  ) {}

  @Query(() => SiteEditor)
  async siteEditor(
    @Arg('projectId', () => ID) projectId: string
  ): Promise<SiteEditor> {
    const user = await this.userService.getCurrentUserWithAuth()
    const { access, manifest, draft, staleSlotIds, inProgress, latestFailed } =
      await this.siteEditorService.getSiteEditor(projectId, user)
    return {
      access,
      setup: manifest?.setup,
      manifest: manifest
        ? {
            commitSha: manifest.commitSha,
            indexedAt: manifest.indexedAt.toISOString(),
            slots: manifest.slots,
          }
        : undefined,
      draft: draft && toSiteEdit(draft),
      staleSlotIds,
      inProgress: inProgress && toSiteEdit(inProgress),
      latestFailed: latestFailed && toSiteEdit(latestFailed),
    }
  }

  // Poll this while an edit is publishing: each call moves it along
  @Query(() => SiteEdit)
  async siteEdit(@Arg('id', () => ID) id: string): Promise<SiteEdit> {
    const user = await this.userService.getCurrentUserWithAuth()
    return toSiteEdit(await this.siteEditorService.getEdit(id, user))
  }

  @Query(() => [SiteEdit])
  async siteEdits(
    @Arg('projectId', () => ID) projectId: string
  ): Promise<SiteEdit[]> {
    const user = await this.userService.getCurrentUserWithAuth()
    const edits = await this.siteEditorService.getEdits(projectId, user)
    return edits.map(toSiteEdit)
  }

  @Mutation(() => SiteEdit)
  async saveSiteDraft(
    @Arg('projectId', () => ID) projectId: string,
    @Arg('changes', () => [SiteChangeInput]) changes: SiteChangeInput[],
    // The commit of the manifest the changes were made on
    @Arg('commitSha', () => String) commitSha: string,
    // `updatedAt` of the draft they replace, left out when there was none
    @Arg('draftUpdatedAt', () => String, { nullable: true })
    draftUpdatedAt?: string
  ): Promise<SiteEdit> {
    const user = await this.userService.getCurrentUserWithAuth()
    return toSiteEdit(
      await this.siteEditorService.saveDraft(
        projectId,
        {
          changes,
          commitSha,
          draftUpdatedAt: draftUpdatedAt ?? undefined,
        },
        user
      )
    )
  }

  @Mutation(() => SiteEdit)
  async publishSiteEdit(@Arg('id', () => ID) id: string): Promise<SiteEdit> {
    const user = await this.userService.getCurrentUserWithAuth()
    return toSiteEdit(await this.siteEditorService.publishEdit(id, user))
  }

  @Mutation(() => SiteEdit)
  async discardSiteEdit(@Arg('id', () => ID) id: string): Promise<SiteEdit> {
    const user = await this.userService.getCurrentUserWithAuth()
    return toSiteEdit(await this.siteEditorService.discardEdit(id, user))
  }

  @Mutation(() => SiteEdit)
  async revertSiteEdit(@Arg('id', () => ID) id: string): Promise<SiteEdit> {
    const user = await this.userService.getCurrentUserWithAuth()
    return toSiteEdit(await this.siteEditorService.revertEdit(id, user))
  }
}
