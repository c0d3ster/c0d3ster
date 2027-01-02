import { describe, expect, it } from 'vitest'

import type { SiteSlot } from '@/models'

import { applyChanges } from './applyChanges'
import { indexSourceFile } from './indexSourceFile'
import { findPublishedSlots, findReferencedSlot, toSlotRef } from './slotRefs'

const path = 'src/app/page.tsx'
const page = (body: string): string =>
  `export default () => (\n  <main>\n${body}\n  </main>\n)\n`
const slotsOf = (content: string): SiteSlot[] =>
  indexSourceFile({ path, content }).slots

const refTo = (slots: SiteSlot[], index: number) => {
  const slot = slots[index]
  if (!slot) throw new Error(`No slot ${index}`)
  return toSlotRef(slots, slot)
}

describe('findReferencedSlot', () => {
  const card = (title: string): string =>
    `    <h2>${title}</h2>\n    <a>Read more</a>`

  it('finds a unique slot after the text around it changed', () => {
    const ref = refTo(slotsOf(page('<h1>Hi</h1><p>Open</p>')), 1)

    const slot = findReferencedSlot(
      slotsOf(page('<h1>Hello there</h1><p>Open</p>')),
      ref
    )

    expect(slot?.value).toBe('Open')
  })

  it('finds nothing once the text itself changed', () => {
    const ref = refTo(slotsOf(page('<h1>Hi</h1>')), 0)

    expect(
      findReferencedSlot(slotsOf(page('<h1>Hello</h1>')), ref)
    ).toBeUndefined()
  })

  it('does not take another copy of the same text for the slot', () => {
    const ref = refTo(slotsOf(page(`${card('One')}\n${card('Two')}`)), 1)

    // The first card is gone, so the second one's link now has the first one's id
    const after = slotsOf(page(card('Two')))

    expect(after.map(({ id }) => id)).toContain(ref.slotId)
    expect(findReferencedSlot(after, ref)).toBeUndefined()
  })

  it('does not take a reordered copy for the slot', () => {
    const ref = refTo(slotsOf(page(`${card('One')}\n${card('Two')}`)), 1)

    const after = slotsOf(page(`${card('Two')}\n${card('One')}`))

    expect(findReferencedSlot(after, ref)).toBeUndefined()
  })
})

describe('findPublishedSlots', () => {
  const publish = (content: string, index: number, after: string) => {
    const slots = slotsOf(content)
    const { id: slotId, kind, value: before } = slots[index]!
    const changes = [{ slotId, kind, before, after }]
    const result = applyChanges({ path, content, slots, changes })
    if (!result.ok) throw new Error(result.reason)
    const edited = result.content
    const published = findPublishedSlots({ path, content, edited, changes })
    return { slots: slotsOf(edited), ref: published.get(slotId) }
  }

  it('points at the new value, even when another slot holds it too', () => {
    const { slots, ref } = publish(page('<h1>Sale</h1><p>Open</p>'), 1, 'Sale')

    expect(ref).toEqual(refTo(slots, 1))
  })

  it('points at text that sits beside other text', () => {
    const content = page(`<p>Hello {'world '}</p>`)
    const { slots, ref } = publish(content, 1, 'planet')

    expect(ref).toEqual(refTo(slots, 1))
  })

  it('leaves out text that joined its neighbor', () => {
    const content = page(`<p>Hello {'world '}</p>`)
    const { id: slotId, kind, value: before } = slotsOf(content)[1]!
    const changes = [{ slotId, kind, before, after: 'planet' }]
    const edited = page('<p>Hello planet</p>')

    expect(findPublishedSlots({ path, content, edited, changes }).size).toBe(0)
  })
})
