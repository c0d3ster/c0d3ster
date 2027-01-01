import { parseExpression } from '@babel/parser'

import type { SiteSlotSyntax } from '@/models'

import { staticString } from './sourceAst'

export type SiteTextSyntax = Exclude<SiteSlotSyntax, 'array'>

// What JSX does to text spread over lines: line breaks and the indentation around them become one
// space. Runs of spaces inside a line are kept.
const collapseJsxText = (source: string): string =>
  source
    .split(/\r\n|\r|\n/)
    .map((line, index, lines) => {
      const start = index === 0 ? line : line.replace(/^[ \t]+/, '')
      return index === lines.length - 1 ? start : start.replace(/[ \t]+$/, '')
    })
    .filter(Boolean)
    .join(' ')

const jsxTextValue = (text: string): string => {
  if (!text) return ''
  const element = parseExpression(`<a>${text}</a>`, { plugins: ['jsx'] })
  const [child, ...rest] = element.type === 'JSXElement' ? element.children : []
  if (child?.type !== 'JSXText' || rest.length > 0) {
    throw new Error('Source is not plain JSX text')
  }
  return child.value
}

const jsxAttributeValue = (source: string): string => {
  const element = parseExpression(`<a b=${source} />`, { plugins: ['jsx'] })
  const attribute =
    element.type === 'JSXElement'
      ? element.openingElement.attributes[0]
      : undefined
  const value = attribute?.type === 'JSXAttribute' ? attribute.value : undefined
  // A template in braces is how encodeSource writes text that holds `${x}`
  const text =
    value?.type === 'JSXExpressionContainer'
      ? staticString(value.expression)
      : value?.type === 'StringLiteral' && value.value
  if (typeof text !== 'string') {
    throw new TypeError('Source is not a JSX attribute string')
  }
  return text
}

const literalValue = (source: string): string => {
  const literal = parseExpression(source)
  if (literal.type === 'StringLiteral') return literal.value
  if (literal.type === 'TemplateLiteral' && literal.expressions.length === 0) {
    return literal.quasis[0]?.value.cooked ?? ''
  }
  throw new Error('Source is not a plain string')
}

/**
 * The text a slot's source renders as. `source` is exactly what sits between the slot's `start` and
 * `end`, so quotes are included. Throws when the source isn't a plain string in that syntax.
 */
export const decodeSource = (
  source: string,
  syntax: SiteTextSyntax
): string => {
  if (syntax === 'jsx_text') return jsxTextValue(collapseJsxText(source))
  if (syntax === 'jsx_attribute') {
    return jsxAttributeValue(source.replace(/\r?\n\s*/g, ' '))
  }
  return literalValue(source)
}

type Quote = "'" | '"'

// ESLint's no-irregular-whitespace allows these in quoted strings, but not in JSX text or templates
const IRREGULAR_SPACE =
  /[\u00A0\u1680\u180E\u2000-\u200B\u202F\u205F\u3000\uFEFF]/g

// ESLint's no-template-curly-in-string rejects this in any quoted string, JSX attributes included
const TEMPLATE_CURLY = /\$\{[^}]+\}/

const JSX_TEXT_ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '{': '&#123;',
  '}': '&#125;',
}

const count = (value: string, character: string): number =>
  value.split(character).length - 1

// The preferred quote, unless the other one means less escaping. Prettier picks the same way.
const pickQuote = (value: string, preferred: Quote): Quote => {
  const other = preferred === "'" ? '"' : "'"
  return count(value, preferred) > count(value, other) ? other : preferred
}

const encodeJsxText = (value: string): string =>
  value
    .replace(/[&<>{}]/g, (character) => JSX_TEXT_ENTITIES[character] ?? '')
    .replace(IRREGULAR_SPACE, (space) => `&#${space.charCodeAt(0)};`)

const encodeTemplate = (value: string): string => {
  const escaped = value
    .replace(/[\\`]|\$(?=\{)/g, '\\$&')
    .replace(IRREGULAR_SPACE, (space) => {
      const code = space.charCodeAt(0).toString(16).toUpperCase()
      return `\\u${code.padStart(4, '0')}`
    })
  return `\`${escaped}\``
}

const encodeQuoted = (value: string, preferred: Quote): string => {
  if (TEMPLATE_CURLY.test(value)) return encodeTemplate(value)
  const quote = pickQuote(value, preferred)
  const escaped = value.replaceAll('\\', '\\\\').replaceAll(quote, `\\${quote}`)
  return `${quote}${escaped}${quote}`
}

const encodeJsxAttribute = (value: string, preferred: Quote): string => {
  if (TEMPLATE_CURLY.test(value)) return `{${encodeTemplate(value)}}`
  const quote = pickQuote(value, preferred)
  const entity = quote === '"' ? '&quot;' : '&apos;'
  const escaped = value.replaceAll('&', '&amp;').replaceAll(quote, entity)
  return `${quote}${escaped}${quote}`
}

/**
 * The source for a value, quotes included, such that `decodeSource` returns the value again. Takes
 * text from `normalizeText`, which has no line breaks or control characters.
 *
 * The quotes can differ from the slot's, to keep the client repo's ESLint and Prettier rules happy.
 * `attributeQuote` is the style to prefer for a JSX attribute, whose syntax doesn't say.
 */
export const encodeSource = (
  value: string,
  syntax: SiteTextSyntax,
  attributeQuote: Quote = '"'
): string => {
  switch (syntax) {
    case 'jsx_text':
      return encodeJsxText(value)
    case 'jsx_attribute':
      return encodeJsxAttribute(value, attributeQuote)
    case 'single_quoted':
      return encodeQuoted(value, "'")
    case 'double_quoted':
      return encodeQuoted(value, '"')
    case 'template_literal':
      return encodeTemplate(value)
  }
}
