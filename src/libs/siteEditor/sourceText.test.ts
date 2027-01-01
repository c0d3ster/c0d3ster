/* eslint-disable no-template-curly-in-string -- the source under test holds template literals */
import { describe, expect, it } from 'vitest'

import type { SiteTextSyntax } from './sourceText'

import { decodeSource, encodeSource } from './sourceText'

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

describe('encodeSource', () => {
  const syntaxes: SiteTextSyntax[] = [
    'jsx_text',
    'jsx_attribute',
    'single_quoted',
    'double_quoted',
    'template_literal',
  ]
  const samples = [
    'Plain text',
    '{braces} and }{',
    '<b>bold</b> > <',
    'Fish & chips &amp; &nbsp; &#123;',
    `It's`,
    'Say "hi"',
    `It's "both" and 'more'`,
    'C:\\new\\table \\',
    '`ticks` \\`',
    '${x} costs $5 ${',
    '\\${x} $${y}',
    '🌲 👩‍👩‍👧 é 日本',
    'a\u00A0b\u200Bc\u3000d\uFEFF',
    ' edges  and  gaps ',
    '// not a comment /* either */',
  ]

  it.each(syntaxes)('round-trips every sample as %s', (syntax) => {
    for (const sample of samples) {
      expect(decodeSource(encodeSource(sample, syntax), syntax)).toBe(sample)
      expect(decodeSource(encodeSource(sample, syntax, "'"), syntax)).toBe(
        sample
      )
    }
  })

  it('uses entities in JSX and backslashes in strings', () => {
    const value = `a\\b & 'c' "d"`

    expect(encodeSource('{a} <b> & "c"', 'jsx_text')).toBe(
      '&#123;a&#125; &lt;b&gt; &amp; "c"'
    )
    expect(encodeSource(value, 'jsx_attribute')).toBe(
      `"a\\b &amp; 'c' &quot;d&quot;"`
    )
    expect(encodeSource(value, 'single_quoted')).toBe(`'a\\\\b & \\'c\\' "d"'`)
    expect(encodeSource('`a` ${b}', 'template_literal')).toBe(
      '`\\`a\\` \\${b}`'
    )
  })

  it('switches quotes when that saves escaping', () => {
    expect(encodeSource(`It's`, 'single_quoted')).toBe(`"It's"`)
    expect(encodeSource('Say "hi"', 'double_quoted')).toBe(`'Say "hi"'`)
    expect(encodeSource('Say "hi"', 'jsx_attribute')).toBe(`'Say "hi"'`)
    expect(encodeSource('Hi', 'jsx_attribute', "'")).toBe(`'Hi'`)
  })

  it('writes ${x} as a template, which ESLint asks for', () => {
    expect(encodeSource('${x}', 'single_quoted')).toBe('`\\${x}`')
    expect(encodeSource('${x}', 'jsx_attribute')).toBe('{`\\${x}`}')
  })
})
