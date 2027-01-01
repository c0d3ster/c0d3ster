import type { SiteChange, SiteSlot } from '@/models'

import type { TextRejection } from './normalizeText'
import type { SiteTextSyntax } from './sourceText'

import { normalizeText } from './normalizeText'
import { descendants, parseSource } from './sourceAst'
import { decodeSource, encodeSource } from './sourceText'

type ChangeRejection =
  | TextRejection
  | 'unknown_slot'
  // Lists are changed item by item, not by replacing text
  | 'unsupported_slot'
  | 'bad_offsets'
  // The source no longer holds the change's `before`
  | 'value_changed'
  | 'overlapping_changes'
  | 'invalid_result'

type ApplyChangesInput = {
  // Path from the repo root
  path: string
  content: string
  // Slots indexed from this exact content. Slots of other files are ignored.
  slots: SiteSlot[]
  changes: SiteChange[]
}

type ApplyChangesResult =
  | { ok: true; content: string }
  // `slotId` is missing when no single change is at fault
  | { ok: false; reason: ChangeRejection; slotId?: string }

type Replacement = {
  slotId: string
  start: number
  end: number
  source: string
}

type PlannedChange =
  | { ok: true; replacement: Replacement }
  | { ok: false; reason: ChangeRejection; slotId: string }

const holdsValue = (
  source: string,
  syntax: SiteTextSyntax,
  value: string
): boolean => {
  try {
    return decodeSource(source, syntax) === value
  } catch {
    return false
  }
}

// Where the braces of each `name={...}` start
const attributeBraces = (path: string, content: string): Set<number> => {
  const root = parseSource(path, content)
  const starts = (root ? descendants(root) : []).flatMap((node) =>
    node.type === 'JSXAttribute' &&
    node.value?.type === 'JSXExpressionContainer'
      ? [node.value.start ?? -1]
      : []
  )
  return new Set(starts)
}

const replaceSlot = (
  content: string,
  attributes: Set<number>,
  { id: slotId, start, end }: SiteSlot,
  syntax: SiteTextSyntax,
  text: string
): Replacement => {
  const quote = content[start] === "'" ? "'" : '"'

  if (syntax === 'jsx_text') {
    // The space around JSX text belongs to the file, not the slot
    const source = encodeSource(text.replace(/^ +| +$/g, ''), syntax)
    return { slotId, start, end, source }
  }

  // ESLint rejects `{'text'}` in JSX once the text no longer needs the braces, so they go too.
  // Text that starts or ends with a space still needs them, except in an attribute.
  const isBraced = content[start - 1] === '{' && content[end] === '}'
  const isAttribute = isBraced && attributes.has(start - 1)
  if (isAttribute || (isBraced && !/^ | $/.test(text))) {
    const source = encodeSource(
      text,
      isAttribute ? 'jsx_attribute' : 'jsx_text',
      quote
    )
    return { slotId, start: start - 1, end: end + 1, source }
  }
  return { slotId, start, end, source: encodeSource(text, syntax, quote) }
}

const planChange = (
  content: string,
  attributes: Set<number>,
  slot: SiteSlot | undefined,
  { slotId, before, after }: SiteChange
): PlannedChange => {
  const reject = (reason: ChangeRejection): PlannedChange => ({
    ok: false,
    reason,
    slotId,
  })

  if (!slot) return reject('unknown_slot')
  const { start, end, syntax } = slot
  if (syntax === 'array') return reject('unsupported_slot')

  const isRange =
    Number.isInteger(start) &&
    Number.isInteger(end) &&
    start >= 0 &&
    start < end &&
    end <= content.length
  if (!isRange) return reject('bad_offsets')
  if (!holdsValue(content.slice(start, end), syntax, before)) {
    return reject('value_changed')
  }

  const normalized = normalizeText(after)
  if (!normalized.ok) return reject(normalized.reason)
  return {
    ok: true,
    replacement: replaceSlot(
      content,
      attributes,
      slot,
      syntax,
      normalized.text
    ),
  }
}

/**
 * Writes changes into one file's source. Either every change is applied or none is, and only the
 * slots themselves change, plus the braces around a JSX string that no longer needs them.
 */
export const applyChanges = ({
  path,
  content,
  slots,
  changes,
}: ApplyChangesInput): ApplyChangesResult => {
  const attributes = attributeBraces(path, content)
  const replacements: Replacement[] = []
  for (const change of changes) {
    const slot = slots.find(
      ({ id, file }) => id === change.slotId && file === path
    )
    const planned = planChange(content, attributes, slot, change)
    if (!planned.ok) return planned
    replacements.push(planned.replacement)
  }

  // Last first, so the offsets of the ones still to come stay right
  replacements.sort((a, b) => b.start - a.start)
  const overlapping = replacements.find(({ end }, index) => {
    const later = replacements[index - 1]
    return later !== undefined && end > later.start
  })
  if (overlapping) {
    const { slotId } = overlapping
    return { ok: false, reason: 'overlapping_changes', slotId }
  }

  const edited = replacements.reduce(
    (source, { start, end, source: replacement }) =>
      source.slice(0, start) + replacement + source.slice(end),
    content
  )
  if (!parseSource(path, edited)) return { ok: false, reason: 'invalid_result' }
  return { ok: true, content: edited }
}
