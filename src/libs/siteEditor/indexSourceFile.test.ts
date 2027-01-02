import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import type { SiteSlot } from '@/models'

import type { SiteTextSyntax } from './sourceText'

import { indexSourceFile } from './index'
import { decodeSource } from './sourceText'

const fixture = (name: string): string =>
  readFileSync(`tests/fixtures/site-editor/${name}.txt`, 'utf8')

const slotsOf = (content: string, path = 'src/app/page.tsx'): SiteSlot[] =>
  indexSourceFile({ path, content }).slots

// Kind, syntax and value of each slot found in a JSX expression
const found = (jsx: string): string[][] =>
  slotsOf(`const a = ${jsx}`).map(({ kind, syntax, value }) => [
    kind,
    syntax,
    value,
  ])

const values = (slots: SiteSlot[], kind: SiteSlot['kind']): string[] =>
  slots.filter((slot) => slot.kind === kind).map(({ value }) => value)

describe('indexSourceFile', () => {
  it('finds the copy on the template home page', () => {
    const slots = slotsOf(fixture('template/page.tsx'))

    expect(values(slots, 'image')).toEqual([])
    expect(values(slots, 'text')).toEqual([
      'A modern web application built with Next.js, GraphQL, and TypeScript',
      'Logo',
      'Welcome to',
      'A modern web application template',
      ' with authentication',
      'Authentication Demo',
      'This template includes:',
      'Public pages (this page)',
      'Protected pages (try accessing',
      '/profile',
      'after signing in)',
      'Sign in/up modals',
      'User session management',
    ])
  })

  it('finds menu labels in the template landing page, not ids or links', () => {
    const slots = slotsOf(fixture('template/LandingPageTemplate.tsx'))

    expect(values(slots, 'text')).toEqual(['Home', 'Contact'])
  })

  it('finds content passed as block data on a generated page', () => {
    const slots = slotsOf(fixture('generated/page.tsx'))

    expect(values(slots, 'image')).toEqual([
      'https://media.example.com/sites/demo/hero.jpg',
      'https://media.example.com/sites/demo/wren.png?w=96',
    ])
    expect(values(slots, 'text')).toEqual(
      expect.arrayContaining([
        'Decks that outlast the weather',
        "Family-run in Maple Hollow since 1998.\nWe'd love to hear from you.",
        'Call (555) 010-0142',
        'They finished a week early and swept up every nail.',
        'Odell Sample',
      ])
    )
  })

  it('finds every kind of text on a hand-written generated page', () => {
    const slots = slotsOf(fixture('generated/about.tsx'))

    expect(values(slots, 'image')).toEqual([
      'https://images.example.com/photo-1500000000000?w=1200',
    ])
    expect(values(slots, 'text')).toEqual([
      'Monday – Friday',
      '8am – 5pm',
      'Saturday',
      'By appointment',
      'Clear prices',
      'Tidy sites',
      'No surprises',
      'About Example & Co.',
      'Builders who say "yes"',
      'A cedar deck at dusk',
      "We're a small crew of carpenters, and we answer our own phone.",
      'Say hello',
      'any time.',
      'Serving Maple Hollow & nearby',
      'Licensed in "most" places',
      'hello@example.com',
      'Get a free quote',
      'Map',
      'Get a free quote',
    ])
  })

  it('reads .ts data files, where angle brackets are casts', () => {
    const content = fixture('generated/gallery.ts')
    const { slots, parsed } = indexSourceFile({
      path: 'src/data/gallery.ts',
      content,
    })

    expect(parsed).toBe(true)
    expect(values(slots, 'image')).toEqual([
      'https://media.example.com/sites/demo/deck-1.webp',
      '/images/porch.jpg',
      '/images/one.jpg',
      '/images/two.jpg',
    ])
    expect(values(slots, 'text')).toContain('Screened porch 🌲 at the lake')
  })

  it.each([
    'template/page.tsx',
    'template/layout.tsx',
    'generated/page.tsx',
    'generated/about.tsx',
  ])('gives ranges that decode to the value in %s', (name) => {
    // Windows line endings must not shift or change anything
    const unix = fixture(name).replaceAll('\r\n', '\n')
    const windows = unix.replaceAll('\n', '\r\n')
    const decoded = (content: string): string[] =>
      slotsOf(content).map(({ start, end, syntax }) =>
        decodeSource(content.slice(start, end), syntax as SiteTextSyntax)
      )

    expect(decoded(unix).length).toBeGreaterThan(0)
    expect(decoded(unix)).toEqual(slotsOf(unix).map(({ value }) => value))
    expect(slotsOf(windows).map(({ value }) => value)).toEqual(decoded(unix))
  })

  it('reports how each string is written', () => {
    expect(found('<p>Hi</p>')).toEqual([['text', 'jsx_text', 'Hi']])
    expect(found('<Card title="Hi" />')).toEqual([
      ['text', 'jsx_attribute', 'Hi'],
    ])
    expect(found("<p>{'Hi'}</p>")).toEqual([['text', 'single_quoted', 'Hi']])
    expect(found('<Card title={"Hi"} />')).toEqual([
      ['text', 'double_quoted', 'Hi'],
    ])
    expect(found('[`Hi`]')).toEqual([['text', 'template_literal', 'Hi']])
  })

  it('puts quotes inside the range and JSX whitespace outside it', () => {
    const content = "const a = <b title={'😀 x'}>\n  Hi there{' '}\n</b>"
    const sources = slotsOf(content.replace('<b', '<B').replace('</b', '</B'))

    expect(sources.map(({ start, end }) => content.slice(start, end))).toEqual([
      "'😀 x'",
      'Hi there',
    ])
  })

  it('skips imports, types, directives and plain code strings', () => {
    const content = `'use client'
      import x from 'x'
      export * from 'y'
      type A = 'one' | { b: 'two' }
      enum C { D = 'three' }
      const e = f('four') as 'five'
      const g = h\`six\`
      const i = \`seven \${e}\``

    expect(slotsOf(content)).toEqual([])
  })

  it('skips names that never hold content, in props and in data', () => {
    expect(
      found(
        '<A className="a" href="/b" id="c" key="d" imageClassName="e" style={{ color: "red" }} />'
      )
    ).toEqual([])
    expect(
      found("{ className: 'a', href: '/b', id: 'c', key: 'd', 'id': ['e'] }")
    ).toEqual([])
  })

  it('skips HTML attributes nobody reads, and code elements', () => {
    expect(
      found('<input type="email" name="email" placeholder="Your email" />')
    ).toEqual([['text', 'jsx_attribute', 'Your email']])
    expect(found('<p><style>{`p { top: 0 }`}</style></p>')).toEqual([])
    expect(found('<iframe src="https://example.com/a" />')).toEqual([])
  })

  it('finds content nested in handlers and props', () => {
    expect(found('<div onClick={() => show({ text: "Thanks" })} />')).toEqual([
      ['text', 'double_quoted', 'Thanks'],
    ])
    expect(found('<Card icon={<b>New</b>} />')).toEqual([
      ['text', 'jsx_text', 'New'],
    ])
  })

  it('tells images from links and text', () => {
    const data = `{
      image: 'https://images.example.com/photo-1?w=9',
      photos: ['https://cdn.example.com/a'],
      cover: '/a.PNG',
      ctaUrl: '/contact',
      logo: 'Our logo',
      file: 'see a.png',
    }`

    expect(found(data).map(([kind]) => kind)).toEqual([
      'image',
      'image',
      'image',
      'text',
      'text',
      'text',
    ])
  })

  it('gives identical strings their own stable ids and context', () => {
    const content = fixture('generated/about.tsx')
    const quotes = slotsOf(content).filter(
      ({ value }) => value === 'Get a free quote'
    )

    expect(quotes.map(({ context }) => context)).toEqual([
      'hello@example.com … Map',
      'Map … ',
    ])
    expect(new Set(slotsOf(content).map(({ id }) => id)).size).toBe(
      slotsOf(content).length
    )
    expect(slotsOf(content)).toEqual(slotsOf(content))
  })

  it('tells text before a slot from text after it', () => {
    const slots = slotsOf('const a = <div><a>Quote</a><p>Map</p><a>Quote</a></div>')

    expect(slots.map(({ context }) => context)).toEqual([
      ' … Map',
      'Quote … Quote',
      'Map … ',
    ])
  })

  it('takes context from the closest text, past any images', () => {
    const images = Array.from({ length: 50 }, () => "'/a.png'").join()
    const slots = slotsOf(
      `const a = ['${'X'.repeat(70)}', ${images}, 'Last']`
    )
    const context = `${'X'.repeat(60)} … Last`

    expect(slots.slice(1, -1).map((slot) => slot.context)).toEqual(
      Array.from({ length: 50 }, () => context)
    )
  })

  it('knows extensionless images by short names and image parents', () => {
    const data = `{
      img: 'https://images.unsplash.com/photo-1?w=9',
      imgUrl: 'https://images.unsplash.com/photo-2',
      heroCover: 'https://images.unsplash.com/photo-3',
      gallery: ['https://images.unsplash.com/photo-4'],
      images: { hero: 'https://images.unsplash.com/photo-5' },
      photos: [{ url: 'https://images.unsplash.com/photo-6' }],
      cover: { sizes: { large: 'https://images.unsplash.com/photo-7' } },
    }`

    expect(found(data).map(([kind]) => kind)).toEqual(
      Array.from({ length: 7 }, () => 'image')
    )
  })

  it('keeps links and words under an image field as text', () => {
    const data = `{
      images: {
        alt: 'https://example.com/a',
        caption: 'A deck at dusk',
        link: 'https://example.com/b',
        ctaUrl: 'https://example.com/c',
        creditLink: { url: 'https://example.com/d' },
        route: '/contact',
      },
      gallery: '/gallery',
      galleryUrl: 'https://example.com/gallery',
      discover: 'https://example.com/discover',
    }`

    expect(found(data).map(([kind]) => kind)).toEqual(
      Array.from({ length: 9 }, () => 'text')
    )
  })

  it('keeps ids when something else in the file changes, and not across files', () => {
    const before = slotsOf('const a = <p>Hi</p>')
    const after = slotsOf('const longer = <p>Hi</p>')
    const elsewhere = slotsOf('const a = <p>Hi</p>', 'src/app/b/page.tsx')

    expect(after[0]?.id).toBe(before[0]?.id)
    expect(elsewhere[0]?.id).not.toBe(before[0]?.id)
  })

  it('flags a file with a syntax error and returns no slots', () => {
    expect(
      indexSourceFile({ path: 'src/app/page.tsx', content: '<p>Hi</p' })
    ).toEqual({ slots: [], parsed: false })
  })
})
