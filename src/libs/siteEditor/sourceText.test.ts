/* eslint-disable no-template-curly-in-string -- the source under test holds template literals */
import { describe, expect, it } from 'vitest'

import { decodeSource } from './sourceText'

describe('decodeSource', () => {
  it('collapses line breaks in JSX text and decodes entities', () => {
    const source = 'Fish &amp; chips,\r\n      served  hot\n\n  &mdash; daily'

    expect(decodeSource(source, 'jsx_text')).toBe(
      'Fish & chips, served  hot — daily'
    )
  })

  it('leaves backslashes alone in JSX text and attributes', () => {
    expect(decodeSource('a\\nb', 'jsx_text')).toBe('a\\nb')
    expect(decodeSource('"a\\nb &quot;c&quot;"', 'jsx_attribute')).toBe(
      'a\\nb "c"'
    )
  })

  it('collapses a line break in an attribute', () => {
    expect(decodeSource('"one\n    two"', 'jsx_attribute')).toBe('one two')
  })

  it('decodes escapes but not entities in quoted strings and templates', () => {
    expect(decodeSource("'It\\'s &amp; \\u00e9'", 'single_quoted')).toBe(
      "It's &amp; é"
    )
    expect(decodeSource('"a\\tb"', 'double_quoted')).toBe('a\tb')
    expect(decodeSource('`\\`$5\\` \\${x}`', 'template_literal')).toBe(
      '`$5` ${x}'
    )
  })

  it('refuses source that is more than a plain string', () => {
    expect(() => decodeSource('a {b} c', 'jsx_text')).toThrow('plain JSX text')
    expect(() => decodeSource('{b}', 'jsx_attribute')).toThrow('JSX attribute')
    expect(() => decodeSource('`a ${b}`', 'template_literal')).toThrow(
      'plain string'
    )
  })
})
