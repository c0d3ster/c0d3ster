// @vitest-environment node
/* eslint-disable no-template-curly-in-string -- the text under test looks like template literals */
import { ESLint } from 'eslint'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import type { SiteChange, SiteSlot } from '@/models'

import { applyChanges, indexSourceFile } from './index'

const PATH = 'src/app/page.tsx'

const TRICKY = [
  'Plain',
  '{a} <b>c</b> & &amp;',
  `It's "quoted"`,
  'back\\slash \\',
  '`tick` ${x} ${',
  'Pine 🌲 & 👩‍👩‍👧',
  'wide\u00A0space',
]

const fixture = (name: string): string =>
  readFileSync(`tests/fixtures/site-editor/${name}.txt`, 'utf8')

const slotsOf = (content: string, path = PATH): SiteSlot[] =>
  indexSourceFile({ path, content }).slots

const changeTo = (
  { id, kind, value }: SiteSlot,
  after: string
): SiteChange => ({ slotId: id, kind, before: value, after })

// Changes the slots holding each `before` and returns the new source, or the whole rejection
const edit = (
  content: string,
  edits: Record<string, string>
): ReturnType<typeof applyChanges> | string => {
  const slots = slotsOf(content)
  const changes = slots.flatMap((slot) => {
    const after = edits[slot.value]
    return after === undefined ? [] : [changeTo(slot, after)]
  })
  const result = applyChanges({ path: PATH, content, slots, changes })
  return result.ok ? result.content : result
}

describe('applyChanges', () => {
  it('applies two changes in one file, whatever order they come in', () => {
    const content = "const a = <p title='One'>Two</p>"
    const slots = slotsOf(content)
    const changes = slots.map((slot) => changeTo(slot, `${slot.value} longer`))
    const expected = {
      ok: true,
      content: "const a = <p title='One longer'>Two longer</p>",
    }

    expect(applyChanges({ path: PATH, content, slots, changes })).toEqual(
      expected
    )
    expect(
      applyChanges({
        path: PATH,
        content,
        slots,
        changes: changes.toReversed(),
      })
    ).toEqual(expected)
  })

  it('keeps everything else, including Windows line endings', () => {
    const content =
      'const a = (\r\n  <p>\r\n    One\r\n    two{" "}\r\n    <b>x</b>\r\n  </p>\r\n)\r\n'

    expect(edit(content, { 'One two': ' New\r\ntext ' })).toBe(
      content.replace('One\r\n    two', 'New text')
    )
  })

  it('drops JSX braces that the new text no longer needs', () => {
    const content = `const a = <C b={'x "y"'}><i />{' b'}</C>`

    expect(edit(content, { 'x "y"': 'new', ' b': 'c' })).toBe(
      `const a = <C b='new'><i />c</C>`
    )
    expect(edit(content, { ' b': ' c' })).toBe(content.replace("' b'", "' c'"))
    // Text that ends in an equals sign is not an attribute, and a spaced attribute still is
    expect(edit("const a = <C b= {'One'}>y={'z'}</C>", { One: 'X', z: 'Z' })).toBe(
      "const a = <C b= 'X'>y={'Z'}</C>"
    )
    expect(edit("const a = <p>\n  {'x'}\n</p>", { x: 'X' })).toBe(
      'const a = <p>\n  X\n</p>'
    )
  })

  it.each([
    ["<p>\n  Hello\n  {'World'}\n  !\n</p>", { World: 'There' }],
    ["<p>\n  {'One'}\n  {'Two'}\n</p>", { One: '1', Two: '2' }],
    ["<p>{'One'} {'Two'}</p>", { One: '1', Two: '2' }],
    [
      "<p>\n  A modern template\n  {' with authentication'}\n</p>",
      { ' with authentication': 'for teams' },
    ],
    ["<p>A &{'x'}</p>", { x: 'lt; y' }],
    ["<>{'x'} done</>", { x: 'y' }],
  ])('keeps braces that hold text apart in %j', (jsx, edits) => {
    const content = `const a = ${jsx}`
    const expected = Object.entries<string>(edits).reduce(
      (source, [before, after]) =>
        source.replace(`'${before}'`, `'${after}'`),
      content
    )

    expect(edit(content, edits)).toBe(expected)
  })

  it.each([
    'template/page.tsx',
    'template/LandingPageTemplate.tsx',
    'generated/page.tsx',
    'generated/about.tsx',
    'generated/gallery.ts',
  ])('writes any text into every slot of %s', (name) => {
    const path = name.endsWith('x') ? PATH : 'src/data/gallery.ts'
    const content = fixture(name)
    const slots = slotsOf(content, path)

    for (const text of TRICKY) {
      for (const slot of slots) {
        const result = applyChanges({
          path,
          content,
          slots,
          changes: [changeTo(slot, text)],
        })

        // The edited file parses, and indexing it finds the new text
        expect(result.ok).toBe(true)

        if (!result.ok) continue

        const after = slotsOf(result.content, path).map(({ value }) => value)

        expect(after.some((value) => value.includes(text))).toBe(true)
      }
    }
  })

  it('leaves source that passes the quote and brace lint rules', async () => {
    const rules = [
      'no-irregular-whitespace',
      'no-template-curly-in-string',
      'no-useless-escape',
      'style/jsx-curly-brace-presence',
      'style/jsx-quotes',
      'style/quotes',
    ]
    // The template's ESLint config matches this repo's for these rules
    const eslint = new ESLint({
      ruleFilter: ({ ruleId }) => rules.includes(ruleId),
    })
    const content = `export const a = <C b='One' c={'x "y" \\'z'}>Two<i />{' three'}</C>
export const d = ['Four', \`Five\`, "Six"]
`
    const lint = async (source: string): Promise<string[]> => {
      const results = await eslint.lintText(source, { filePath: PATH })
      return results
        .flatMap(({ messages }) => messages)
        .map(({ ruleId, message }) => `${ruleId}: ${message}`)
    }

    // Proves the rules are on, so that an empty result means something
    expect(
      await lint("export const a = <C b={'x'} />\nexport const b = '${x}'\n")
    ).toHaveLength(2)

    for (const text of TRICKY) {
      const slots = slotsOf(content)
      const changes = slots.map((slot) => changeTo(slot, text))
      const result = applyChanges({ path: PATH, content, slots, changes })

      expect(changes).toHaveLength(7)
      expect(result.ok && (await lint(result.content))).toEqual([])
    }
  }, 60_000)

  describe('rejects', () => {
    const content = "const a = ['One', 'Two']"
    const [one, two] = slotsOf(content)
    if (!one || !two) throw new Error('Expected two slots')

    const reject = (
      slots: SiteSlot[],
      changes: SiteChange[],
      source = content
    ): ReturnType<typeof applyChanges> =>
      applyChanges({ path: PATH, content: source, slots, changes })

    it('every change when one is bad', () => {
      expect(
        reject([one, two], [changeTo(one, 'New'), changeTo(two, ' ')])
      ).toEqual({ ok: false, reason: 'empty_text', slotId: two.id })
    })

    it('a slot that no longer holds the value', () => {
      const change = changeTo(one, 'New')
      const rejection = { ok: false, reason: 'value_changed', slotId: one.id }

      expect(reject([one], [change], "const a = ['Uno', 'Two']")).toEqual(
        rejection
      )
      // No longer a string at all
      expect(reject([one], [change], `  ${content}`)).toEqual(rejection)
    })

    it('a slot that is missing or in another file', () => {
      const rejection = { ok: false, reason: 'unknown_slot', slotId: one.id }

      expect(reject([two], [changeTo(one, 'New')])).toEqual(rejection)
      expect(
        reject([{ ...one, file: 'src/b.tsx' }], [changeTo(one, 'New')])
      ).toEqual(rejection)
    })

    it('a change that leaves the source as it was', () => {
      const source = 'const a = <p>Hello<b>World</b></p>'
      const [hello] = slotsOf(source)
      if (!hello) throw new Error('Expected a slot')

      expect(reject([hello], [changeTo(hello, 'Hello ')], source)).toEqual({
        ok: false,
        reason: 'no_change',
        slotId: hello.id,
      })
      expect(reject([one], [changeTo(one, 'One')])).toMatchObject({
        reason: 'no_change',
      })
    })

    it('a list slot', () => {
      expect(
        reject([{ ...one, syntax: 'array' }], [changeTo(one, 'New')])
      ).toMatchObject({ reason: 'unsupported_slot' })
    })

    it.each([
      [-1, 5],
      [5, 5],
      [6, 5],
      [1.5, 5],
      [0, content.length + 1],
      [Number.NaN, 5],
    ])('the range %d to %d', (start, end) => {
      expect(
        reject([{ ...one, start, end }], [changeTo(one, 'New')])
      ).toMatchObject({ reason: 'bad_offsets' })
    })

    it('overlapping changes', () => {
      expect(
        reject([one], [changeTo(one, 'New'), changeTo(one, 'Newer')])
      ).toEqual({ ok: false, reason: 'overlapping_changes', slotId: one.id })
    })

    it('control characters and text that is too long', () => {
      expect(reject([one], [changeTo(one, 'a\u0000')])).toMatchObject({
        reason: 'control_characters',
      })
      expect(reject([one], [changeTo(one, 'a'.repeat(2001))])).toMatchObject({
        reason: 'too_long',
      })
    })

    it('a result that does not parse', () => {
      expect(reject([one], [changeTo(one, 'New')], `${content} ]`)).toEqual({
        ok: false,
        reason: 'invalid_result',
      })
    })
  })
})
