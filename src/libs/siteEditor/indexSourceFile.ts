import type {
  JSXAttribute,
  JSXElement,
  JSXSpreadAttribute,
  Node,
} from '@babel/types'

import { createHash } from 'node:crypto'

import type { SiteSlot, SiteSlotKind } from '@/models'

import type { SiteTextSyntax } from './sourceText'

import { isCodeString } from './codeStrings'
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
// Matched as whole words, so `discover` isn't a cover. `galleryUrl` is left out, as it names a page.
const SHORT_IMAGE_NAME =
  /(?:^(?:img|cover)|Img|Cover|_(?:img|cover))(?:s|s?(?:[Ss]rc|[Uu]rl|URL))?$|(?:^g|G|_g)aller(?:y|ies)$/
// Fields of an image that hold a link or words, such as `ctaUrl` or `caption`
const NOT_IMAGE_NAME =
  /(?:alt|caption|credit|cta|description|href|label|link|page|site|text|title|website)s?$/i
const LINK_URL_NAME = /(?:[a-z0-9]U(?:rl|RL)|_url)s?$/
const ABSOLUTE_URL = /^(?:https?:)?\/\//i

const isSkippedName = (name: string): boolean =>
  SKIPPED_NAMES.has(name) || /(?:ClassName|Styles?)$/.test(name)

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

const isImageName = (name: string): boolean =>
  IMAGE_NAME.test(name) || SHORT_IMAGE_NAME.test(name)

// Whether a property of an object inside an image field can still hold an image
const canHoldImage = (name: string): boolean =>
  isImageName(name) ||
  !(NOT_IMAGE_NAME.test(name) || LINK_URL_NAME.test(name))

// `inImage` marks a value somewhere under an image field, such as `images.hero`. That and the short
// names only count for a full address, so a route such as `gallery: '/gallery'` stays text.
const slotKind = (
  value: string,
  name?: string,
  inImage = false
): SiteSlotKind => {
  if (name === 'src') return 'image'
  if (!URL_START.test(value)) return 'text'
  const isImage =
    IMAGE_FILE.test(value) ||
    (name !== undefined && IMAGE_NAME.test(name)) ||
    (ABSOLUTE_URL.test(value) &&
      (inImage || (name !== undefined && SHORT_IMAGE_NAME.test(name))))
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
    name?: string,
    inImage?: boolean
  ): void => {
    const value = decodeSource(content.slice(start, end), syntax)
    if (!value.trim()) return
    const kind = slotKind(value, name, inImage)
    const isCode = syntax !== 'jsx_text' && isCodeString(value, name)
    if (kind === 'text' && isCode) return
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
  const visit = (
    wrapped: Node,
    isContent = false,
    name?: string,
    inImage = false
  ): void => {
    const node = unwrapTypes(wrapped)
    const { start, end } = node
    if (typeof start !== 'number' || typeof end !== 'number') return
    if (node.type.startsWith('TS')) return

    switch (node.type) {
      case 'StringLiteral': {
        const isSingle = content[start] === "'"
        const syntax = isSingle ? 'single_quoted' : 'double_quoted'
        if (isContent) add(start, end, syntax, name, inImage)
        return
      }
      case 'TemplateLiteral':
        if (isContent && node.expressions.length === 0) {
          add(start, end, 'template_literal', name, inImage)
        }
        node.expressions.forEach((expression) => visit(expression))
        return
      case 'ArrayExpression':
        node.elements.forEach(
          (item) => item && visit(item, true, name, inImage)
        )
        return
      case 'ObjectExpression': {
        const isImage = inImage || (name !== undefined && isImageName(name))
        node.properties.forEach((property) =>
          visit(property, false, undefined, isImage)
        )
        return
      }
      case 'ObjectProperty': {
        const property = propertyName(node)
        if (property !== undefined && isSkippedName(property)) return
        const isImage =
          inImage && (property === undefined || canHoldImage(property))
        visit(node.value, true, property, isImage)
        return
      }
      case 'JSXText':
        addJsxText(start, end)
        return
      case 'JSXExpressionContainer':
        visit(node.expression, true, 'children')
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

// For each candidate, the start of the closest text before it, or '' when there is none
const textBefore = (candidates: Candidate[]): string[] => {
  let previous = ''
  return candidates.map(({ kind, value }) => {
    const near = previous
    if (kind === 'text') previous = value.slice(0, CONTEXT_LENGTH)
    return near
  })
}

// The closest text on either side, which is what sets two identical strings apart on a page. The
// separator is always there, so text before a slot can't be mistaken for text after it. One pass
// each way, as a file can hold tens of thousands of strings.
const contextsOf = (candidates: Candidate[]): string[] => {
  const after = textBefore(candidates.toReversed()).reverse()
  return textBefore(candidates).map(
    (before, index) => `${before} … ${after[index]}`
  )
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
  const contexts = contextsOf(candidates)
  const slots = candidates.map((candidate, index): SiteSlot => {
    const { kind, value } = candidate
    const identity = JSON.stringify([file.path, kind, value])
    const copy = copies.get(identity) ?? 0
    copies.set(identity, copy + 1)
    const id = createHash('sha256')
      .update(`${identity}#${copy}`)
      .digest('hex')
      .slice(0, 16)
    return { id, ...candidate, context: contexts[index] ?? '' }
  })
  return { slots, parsed: true }
}
