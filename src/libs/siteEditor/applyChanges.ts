import type { Node } from '@babel/types'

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
  // The source would stay exactly as it is
  | 'no_change'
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

type TextChange = {
  slot: SiteSlot
  syntax: SiteTextSyntax
  text: string
}

type CheckedChange =
  | { ok: true; change: TextChange }
  | { ok: false; reason: ChangeRejection; slotId: string }

// What sits next to a `{...}` child, ignoring whitespace
type Neighbors = {
  besideText: boolean
  // Where the neighboring `{...}` start
  braces: number[]
}

type JsxBraces = {
  // Where the braces of each `name={...}` start
  attributes: Set<number>
  // The neighbors of each `{...}` child, by where it starts
  children: Map<number, Neighbors>
}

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

const childNeighbors = (
  content: string,
  node: Node
): [number, Neighbors][] => {
  if (node.type !== 'JSXElement' && node.type !== 'JSXFragment') return []
  const children = node.children.filter(
    ({ type, start, end }) =>
      type !== 'JSXText' ||
      !/^[ \t\r\n]*$/.test(content.slice(start ?? 0, end ?? 0))
  )
  return children.map((child, index) => {
    const beside = [children[index - 1], children[index + 1]]
    const neighbors = {
      besideText: beside.some((near) => near?.type === 'JSXText'),
      braces: beside.flatMap((near) =>
        near?.type === 'JSXExpressionContainer' ? [near.start ?? -1] : []
      ),
    }
    return [child.start ?? -1, neighbors]
  })
}

const jsxBraces = (path: string, content: string): JsxBraces => {
  const root = parseSource(path, content)
  const nodes = root ? descendants(root) : []
  const attributes = nodes.flatMap((node) =>
    node.type === 'JSXAttribute' &&
    node.value?.type === 'JSXExpressionContainer'
      ? [node.value.start ?? -1]
      : []
  )
  return {
    attributes: new Set(attributes),
    children: new Map(
      nodes.flatMap((node) => childNeighbors(content, node))
    ),
  }
}

const isBraced = (content: string, { start, end }: SiteSlot): boolean =>
  content[start - 1] === '{' && content[end] === '}'

// A JSX child in braces whose new text could do without them. Text that starts or ends with a space
// still needs them.
const couldUnbrace = (
  content: string,
  { attributes }: JsxBraces,
  { slot, syntax, text }: TextChange
): boolean =>
  syntax !== 'jsx_text' &&
  isBraced(content, slot) &&
  !attributes.has(slot.start - 1) &&
  !/^ | $/.test(text)

const replaceSlot = (
  content: string,
  braces: JsxBraces,
  unbraceable: Set<number>,
  change: TextChange
): Replacement => {
  const { slot, syntax, text } = change
  const { id: slotId, start, end } = slot
  const quote = content[start] === "'" ? "'" : '"'

  if (syntax === 'jsx_text') {
    // The space around JSX text belongs to the file, not the slot
    const source = encodeSource(text.replace(/^ +| +$/g, ''), syntax)
    return { slotId, start, end, source }
  }

  // ESLint rejects `{'text'}` once the text no longer needs the braces, so they go too
  if (isBraced(content, slot) && braces.attributes.has(start - 1)) {
    const source = encodeSource(text, 'jsx_attribute', quote)
    return { slotId, start: start - 1, end: end + 1, source }
  }

  // Without its braces a string joins any text next to it, which can change the spacing, turn the
  // two into one slot or complete an entity such as `&lt;`. Those keep their braces.
  const neighbors = braces.children.get(start - 1)
  const staysApart =
    !neighbors?.besideText &&
    !neighbors?.braces.some((brace) => unbraceable.has(brace))
  if (couldUnbrace(content, braces, change) && staysApart) {
    const source = encodeSource(text, 'jsx_text')
    return { slotId, start: start - 1, end: end + 1, source }
  }
  return { slotId, start, end, source: encodeSource(text, syntax, quote) }
}

const checkChange = (
  content: string,
  slot: SiteSlot | undefined,
  { slotId, before, after }: SiteChange
): CheckedChange => {
  const reject = (reason: ChangeRejection): CheckedChange => ({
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
  return { ok: true, change: { slot, syntax, text: normalized.text } }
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
  const checked: TextChange[] = []
  for (const change of changes) {
    const slot = slots.find(
      ({ id, file }) => id === change.slotId && file === path
    )
    const result = checkChange(content, slot, change)
    if (!result.ok) return result
    checked.push(result.change)
  }

  const braces = jsxBraces(path, content)
  const unbraceable = new Set(
    checked
      .filter((change) => couldUnbrace(content, braces, change))
      .map(({ slot }) => slot.start - 1)
  )
  const replacements: Replacement[] = []
  for (const change of checked) {
    const replacement = replaceSlot(content, braces, unbraceable, change)
    const { slotId, start, end, source } = replacement
    if (content.slice(start, end) === source) {
      return { ok: false, reason: 'no_change', slotId }
    }
    replacements.push(replacement)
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
