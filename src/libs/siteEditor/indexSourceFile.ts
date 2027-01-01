import type {
  JSXAttribute,
  JSXElement,
  JSXSpreadAttribute,
  Node,
} from '@babel/types'

import { createHash } from 'node:crypto'

import type { SiteSlot, SiteSlotKind } from '@/models'

import type { SiteTextSyntax } from './sourceText'

import { childNodes, parseSource, propertyName, unwrapTypes } from './sourceAst'
import { decodeSource } from './sourceText'

type SourceFile = {
  // Path from the repo root
  path: string
  content: string
}

type IndexedFile = {
  slots: SiteSlot[]
  // False when the file has a syntax error, in which case there are no slots
  parsed: boolean
}

// A string found in the source, before it gets an id and context
type Candidate = Omit<SiteSlot, 'id' | 'context'>

const CONTEXT_LENGTH = 60

// Attributes and data fields that never hold content, with everything under them
const SKIPPED_NAMES = new Set([
  'className',
  'class',
  'href',
  'id',
  'key',
  'style',
  '__html',
])

// On an HTML element only these hold something a visitor sees. A component can take content in any
// prop, so its props are only checked against SKIPPED_NAMES.
const HTML_CONTENT_ATTRIBUTES = new Set([
  'alt',
  'aria-label',
  'label',
  'placeholder',
  'src',
  'title',
])

const CODE_ELEMENTS = new Set(['script', 'style', 'Script'])
const NON_IMAGE_SOURCES = new Set(['audio', 'embed', 'iframe', 'video'])

const URL_START = /^(?:https?:\/)?\//i
const IMAGE_FILE = /\.(?:avif|gif|jpe?g|png|svg|webp)(?:[?#].*)?$/i
const IMAGE_NAME =
  /(?:avatar|image|logo|photo|picture|poster|src|thumbnail)s?(?:src|url)?$/i

const isSkippedName = (name: string): boolean =>
  SKIPPED_NAMES.has(name) || name.endsWith('ClassName')

const isSkippedAttribute = (element: string, name: string): boolean =>
  isSkippedName(name) || (name === 'src' && NON_IMAGE_SOURCES.has(element))

const isContentAttribute = (element: string, name: string): boolean =>
  !/^[a-z]/.test(element) || HTML_CONTENT_ATTRIBUTES.has(name)

// Undefined for a spread or a namespaced name such as xlink:href
const attributeName = (
  attribute: JSXAttribute | JSXSpreadAttribute
): string | undefined =>
  attribute.type === 'JSXAttribute' && attribute.name.type === 'JSXIdentifier'
    ? attribute.name.name
    : undefined

// Names like Motion.div are components
const elementName = ({ openingElement: { name } }: JSXElement): string =>
  name.type === 'JSXIdentifier' ? name.name : 'Component'

const slotKind = (value: string, name?: string): SiteSlotKind => {
  if (name === 'src') return 'image'
  const isImage =
    URL_START.test(value) &&
    (IMAGE_FILE.test(value) || (name !== undefined && IMAGE_NAME.test(name)))
  return isImage ? 'image' : 'text'
}

const findCandidates = (
  root: Node,
  { path, content }: SourceFile
): Candidate[] => {
  const found: Candidate[] = []

  const add = (
    start: number,
    end: number,
    syntax: SiteTextSyntax,
    name?: string
  ): void => {
    const value = decodeSource(content.slice(start, end), syntax)
    if (!value.trim()) return
    const kind = slotKind(value, name)
    found.push({ kind, file: path, start, end, value, syntax })
  }

  // The space around JSX text stays outside the slot, so an edit can't remove the indentation or
  // the gap before a neighboring element
  const addJsxText = (nodeStart: number, nodeEnd: number): void => {
    const source = content.slice(nodeStart, nodeEnd)
    const text = source.replace(/^[ \t\r\n]+/, '')
    const start = nodeEnd - text.length
    add(start, start + text.replace(/[ \t\r\n]+$/, '').length, 'jsx_text')
  }

  // `isContent` marks a place where a string is content: an array item, a property, a prop or a JSX
  // child. `name` is the property or prop it belongs to. Strings anywhere else, such as imports,
  // directives and function arguments, never become slots.
  const visit = (wrapped: Node, isContent = false, name?: string): void => {
    const node = unwrapTypes(wrapped)
    const { start, end } = node
    if (typeof start !== 'number' || typeof end !== 'number') return
    if (node.type.startsWith('TS')) return

    switch (node.type) {
      case 'StringLiteral': {
        const isSingle = content[start] === "'"
        const syntax = isSingle ? 'single_quoted' : 'double_quoted'
        if (isContent) add(start, end, syntax, name)
        return
      }
      case 'TemplateLiteral':
        if (isContent && node.expressions.length === 0) {
          add(start, end, 'template_literal', name)
        }
        node.expressions.forEach((expression) => visit(expression))
        return
      case 'ArrayExpression':
        node.elements.forEach((item) => item && visit(item, true, name))
        return
      case 'ObjectProperty': {
        const property = propertyName(node)
        if (property !== undefined && isSkippedName(property)) return
        visit(node.value, true, property)
        return
      }
      case 'JSXText':
        addJsxText(start, end)
        return
      case 'JSXExpressionContainer':
        visit(node.expression, true)
        return
      case 'JSXElement': {
        const element = elementName(node)
        if (CODE_ELEMENTS.has(element)) return
        node.openingElement.attributes.forEach((attribute) => {
          const prop = attributeName(attribute)
          if (prop === undefined) {
            visit(attribute)
            return
          }
          const value = attribute.type === 'JSXAttribute' && attribute.value
          if (!value || isSkippedAttribute(element, prop)) return

          const holdsContent = isContentAttribute(element, prop)
          if (value.type === 'JSXExpressionContainer') {
            // Other attributes can still hold content further down, such as text set by a click
            // handler
            visit(value.expression, holdsContent, prop)
          } else if (value.type !== 'StringLiteral') {
            visit(value)
          } else if (holdsContent && value.start != null && value.end != null) {
            add(value.start, value.end, 'jsx_attribute', prop)
          }
        })
        node.children.forEach((child) => visit(child))
        return
      }
      default:
        childNodes(node).forEach((child) => visit(child))
    }
  }

  visit(root)
  return found.sort((a, b) => a.start - b.start)
}

// The closest text on either side, which is what sets two identical strings apart on a page
const contextOf = (candidates: Candidate[], index: number): string => {
  const isText = ({ kind }: Candidate): boolean => kind === 'text'
  const before = candidates.slice(0, index).findLast(isText)
  const after = candidates.slice(index + 1).find(isText)
  return [before, after]
    .flatMap((near) => (near ? [near.value.slice(0, CONTEXT_LENGTH)] : []))
    .join(' … ')
}

/**
 * Finds the text and images in one source file that may be editable. Whether a slot is really
 * content is settled later, by matching it against what the live page shows.
 *
 * Ids come from the file, the value and which copy of the value it is, not from the offset, so they
 * survive unrelated edits to the file.
 */
export const indexSourceFile = (file: SourceFile): IndexedFile => {
  const root = parseSource(file.path, file.content)
  if (!root) return { slots: [], parsed: false }

  const copies = new Map<string, number>()
  const candidates = findCandidates(root, file)
  const slots = candidates.map((candidate, index): SiteSlot => {
    const { kind, value } = candidate
    const identity = JSON.stringify([file.path, kind, value])
    const copy = copies.get(identity) ?? 0
    copies.set(identity, copy + 1)
    const id = createHash('sha256')
      .update(`${identity}#${copy}`)
      .digest('hex')
      .slice(0, 16)
    return { id, ...candidate, context: contextOf(candidates, index) }
  })
  return { slots, parsed: true }
}
