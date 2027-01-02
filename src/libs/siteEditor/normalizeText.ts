export const MAX_TEXT_LENGTH = 2000

export type TextRejection = 'empty_text' | 'control_characters' | 'too_long'

type NormalizedText =
  { ok: true; text: string } | { ok: false; reason: TextRejection }

/** Turns what a client typed into one line of plain text, or says why it can't be used. */
export const normalizeText = (input: string): NormalizedText => {
  const text = input.replace(/[\r\n\u2028\u2029]+/g, ' ')
  if (!text.trim()) return { ok: false, reason: 'empty_text' }
  // Half of a surrogate pair can't be saved as UTF-8, so it counts as a control character
  if (/[\p{Cc}\p{Cs}]/u.test(text)) {
    return { ok: false, reason: 'control_characters' }
  }
  if (text.length > MAX_TEXT_LENGTH) return { ok: false, reason: 'too_long' }
  return { ok: true, text }
}
