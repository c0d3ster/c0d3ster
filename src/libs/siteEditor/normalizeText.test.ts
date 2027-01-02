import { describe, expect, it } from 'vitest'

import { MAX_TEXT_LENGTH, normalizeText } from './normalizeText'

describe('normalizeText', () => {
  it('collapses line breaks to one space and keeps the rest', () => {
    expect(normalizeText(' One\r\n\r\ntwo\nthree\u2028four 🌲')).toEqual({
      ok: true,
      text: ' One two three four 🌲',
    })
  })

  it.each(['', '   ', '\n\r\n'])('rejects empty text %j', (input) => {
    expect(normalizeText(input)).toEqual({ ok: false, reason: 'empty_text' })
  })

  it.each(['a\u0000b', 'a\tb', 'a\u007Fb', 'a\u0085b', 'a\uD83Db'])(
    'rejects control characters and broken emoji in %j',
    (input) => {
      expect(normalizeText(input)).toEqual({
        ok: false,
        reason: 'control_characters',
      })
    }
  )

  it('rejects text over the limit instead of cutting it', () => {
    const longest = 'a'.repeat(MAX_TEXT_LENGTH)

    expect(normalizeText(longest)).toEqual({ ok: true, text: longest })
    expect(normalizeText(`${longest}a`)).toEqual({
      ok: false,
      reason: 'too_long',
    })
  })
})
