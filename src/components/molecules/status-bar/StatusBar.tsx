'use client'

import { useEffect, useRef, useState } from 'react'

import { TypewriterEffect } from '@/components/atoms'

type StatusBarProps = {
  lines: string[]
  speed?: number
}

/** How far the next section can rise before its heading would reach the bar. */
const NEXT_SECTION_MARGIN = '0px 0px -140px 0px'

/**
 * Status lines pinned to the bottom of the viewport. An empty slot holds their
 * place in the section, and the bar shows while that slot is on screen,
 * until the next section's heading reaches it.
 * Must not sit inside a transformed parent (e.g. ScrollFade), which would
 * break the fixed positioning.
 */
export const StatusBar = ({
  lines,
  speed = 65,
}: StatusBarProps): React.JSX.Element => {
  const slotRef = useRef<HTMLDivElement>(null)
  const [isVisible, setIsVisible] = useState(false)
  const [hasEntered, setHasEntered] = useState(false)

  useEffect(() => {
    const slot = slotRef.current
    if (!slot) return

    let isSlotOnScreen = false
    let isNextSectionInTheWay = false

    const update = (): void => {
      const shouldShow = isSlotOnScreen && !isNextSectionInTheWay
      setIsVisible(shouldShow)
      if (shouldShow) setHasEntered(true)
    }

    const slotObserver = new IntersectionObserver((entries) => {
      isSlotOnScreen = entries.at(-1)?.isIntersecting ?? false
      update()
    })
    slotObserver.observe(slot)

    const nextSectionObserver = new IntersectionObserver(
      (entries) => {
        isNextSectionInTheWay = entries.at(-1)?.isIntersecting ?? false
        update()
      },
      { rootMargin: NEXT_SECTION_MARGIN }
    )
    const nextSection = slot.closest('section')?.nextElementSibling
    if (nextSection) nextSectionObserver.observe(nextSection)

    return () => {
      slotObserver.disconnect()
      nextSectionObserver.disconnect()
    }
  }, [])

  return (
    <>
      <div ref={slotRef} aria-hidden='true' className='mt-16 h-15' />
      <div
        data-testid='status-bar'
        aria-hidden={!isVisible}
        className={`pointer-events-none fixed inset-x-0 bottom-4 z-30 text-center font-mono text-sm text-green-600 transition-opacity duration-300 ${isVisible ? 'opacity-40' : 'opacity-0'}`}
      >
        {/* Mounted on first entry so the typing plays when the bar appears */}
        {hasEntered &&
          lines.map((line) => (
            <p key={line}>
              <TypewriterEffect text={line} speed={speed} />
            </p>
          ))}
      </div>
    </>
  )
}
