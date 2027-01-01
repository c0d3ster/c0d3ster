import type { File, Node } from '@babel/types'

import { parse } from '@babel/parser'

/** Parses a TypeScript file, or returns null when it has a syntax error. */
export const parseSource = (path: string, content: string): File | null => {
  try {
    return parse(content, {
      sourceType: 'module',
      // In a .ts file `<T>value` is a cast, which the jsx plugin would misread
      plugins: path.endsWith('x') ? ['typescript', 'jsx'] : ['typescript'],
    })
  } catch {
    return null
  }
}

const isNode = (value: unknown): value is Node =>
  typeof value === 'object' &&
  value !== null &&
  'type' in value &&
  typeof value.type === 'string'

/** A node's direct children, in no particular order. */
export const childNodes = (node: Node): Node[] => {
  const values: unknown[] = Object.values(node)
  return values.flat().filter(isNode)
}

/** The node and everything under it. Comments aren't part of the tree. */
export const descendants = (node: Node): Node[] => [
  node,
  ...childNodes(node).flatMap(descendants),
]

/** Drops `as const`, `<X>`, `satisfies X` and `!` from around a value. */
export const unwrapTypes = (node: Node): Node =>
  node.type === 'TSAsExpression' ||
  node.type === 'TSTypeAssertion' ||
  node.type === 'TSSatisfiesExpression' ||
  node.type === 'TSNonNullExpression'
    ? unwrapTypes(node.expression)
    : node

/** The text of a string or a template without substitutions. */
export const staticString = (node: Node): string | undefined => {
  const value = unwrapTypes(node)
  if (value.type === 'StringLiteral') return value.value
  if (value.type === 'TemplateLiteral' && value.expressions.length === 0) {
    return value.quasis[0]?.value.cooked ?? undefined
  }
  return undefined
}

/** The name of a plain `key: value` property. */
export const propertyName = (node: Node): string | undefined => {
  if (node.type !== 'ObjectProperty' || node.computed) return undefined
  if (node.key.type === 'Identifier') return node.key.name
  return node.key.type === 'StringLiteral' ? node.key.value : undefined
}
