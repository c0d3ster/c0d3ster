import { parseExpression } from '@babel/parser'

import type { SiteSlotSyntax } from '@/models'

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
  if (
    attribute?.type !== 'JSXAttribute' ||
    attribute.value?.type !== 'StringLiteral'
  ) {
    throw new Error('Source is not a JSX attribute string')
  }
  return attribute.value.value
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
 *
 * Writing a value back to source belongs in this file too, so the two directions can't drift.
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
