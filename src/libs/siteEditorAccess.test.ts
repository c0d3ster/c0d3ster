import { describe, expect, it } from 'vitest'

import { getSiteEditorAccess } from './siteEditorAccess'

const nothing = {
  canOpen: false,
  canEditText: false,
  canReplacePhoto: false,
  canEditGallery: false,
  canRequestAiChange: false,
  canRequestQuote: false,
}

const everything = {
  canOpen: true,
  canEditText: true,
  canReplacePhoto: true,
  canEditGallery: true,
  canRequestAiChange: true,
  canRequestQuote: true,
}

describe('getSiteEditorAccess', () => {
  it('lets Hosted look around and ask for a quote', () => {
    expect(getSiteEditorAccess({ plan: 'hosted' })).toEqual({
      canOpen: true,
      canEditText: false,
      canReplacePhoto: false,
      canEditGallery: false,
      canRequestAiChange: false,
      canRequestQuote: true,
    })
  })

  it('gives Maintained everything but AI requests', () => {
    expect(getSiteEditorAccess({ plan: 'maintained' })).toEqual({
      canOpen: true,
      canEditText: true,
      canReplacePhoto: true,
      canEditGallery: true,
      canRequestAiChange: false,
      canRequestQuote: true,
    })
  })

  it('gives Managed everything', () => {
    expect(getSiteEditorAccess({ plan: 'managed' })).toEqual(everything)
  })

  it('gives nothing without a known plan', () => {
    expect(getSiteEditorAccess({})).toEqual(nothing)
    expect(getSiteEditorAccess({ plan: null })).toEqual(nothing)
    expect(getSiteEditorAccess({ plan: 'retired' })).toEqual(nothing)
  })

  it('gives admins everything, whatever the plan', () => {
    expect(getSiteEditorAccess({ isAdmin: true })).toEqual(everything)
    expect(getSiteEditorAccess({ plan: 'hosted', isAdmin: true })).toEqual(
      everything
    )
  })

  it('accepts the client enum casing', () => {
    expect(getSiteEditorAccess({ plan: 'Maintained' })).toEqual(
      getSiteEditorAccess({ plan: 'maintained' })
    )
  })
})
