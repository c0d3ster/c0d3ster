import type { SiteChange, SiteSlot, SiteSlotRef } from '@/models'

import { indexSourceFile } from './indexSourceFile'

const countCopies = (
  slots: SiteSlot[],
  { file, kind, value }: SiteSlot
): number =>
  slots.filter(
    (slot) => slot.file === file && slot.kind === kind && slot.value === value
  ).length

export const toSlotRef = (slots: SiteSlot[], slot: SiteSlot): SiteSlotRef => ({
  slotId: slot.id,
  context: slot.context,
  copies: countCopies(slots, slot),
})

/**
 * Finds the slot a reference points at in a newer index, or nothing when it is gone or might be
 * another copy of the same text. The text around it only counts when there are copies, so editing
 * one paragraph doesn't invalidate a change to the next.
 */
export const findReferencedSlot = (
  slots: SiteSlot[],
  { slotId, context, copies }: SiteSlotRef
): SiteSlot | undefined => {
  const slot = slots.find(({ id }) => id === slotId)
  if (!slot) return undefined
  if (countCopies(slots, slot) !== copies) return undefined
  return copies === 1 || slot.context === context ? slot : undefined
}

type PublishedSlotsInput = {
  path: string
  // The file before and after the changes
  content: string
  edited: string
  changes: SiteChange[]
}

/** Where each change's new value sits in the edited file, keyed by the id of the slot it changed. */
export const findPublishedSlots = ({
  path,
  content,
  edited,
  changes,
}: PublishedSlotsInput): Map<string, SiteSlotRef> => {
  const before = indexSourceFile({ path, content }).slots
  const after = indexSourceFile({ path, content: edited }).slots
  // Slots keep their order, unless new text joined the text next to it
  if (before.length !== after.length) return new Map()

  const found = changes.flatMap((change): [string, SiteSlotRef][] => {
    const slot = after[before.findIndex(({ id }) => id === change.slotId)]
    const isPublished = slot?.value.trim() === change.after.trim()
    return slot && isPublished ? [[change.slotId, toSlotRef(after, slot)]] : []
  })
  return new Map(found)
}
