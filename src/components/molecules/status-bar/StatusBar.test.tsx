import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { StatusBar } from './StatusBar'

vi.mock('@/components/atoms', () => ({
  TypewriterEffect: ({ text }: { text: string }) => <span>{text}</span>,
}))

type ObserverCallback = (entries: { isIntersecting: boolean }[]) => void

const callbacks = new Map<Element, ObserverCallback>()

class MockIntersectionObserver {
  constructor(private callback: ObserverCallback) {}

  observe = (element: Element): void => {
    callbacks.set(element, this.callback)
  }

  disconnect = vi.fn()
}

const notify = (
  isIntersecting: boolean,
  element = screen.getByTestId('status-bar').previousElementSibling
): void => {
  if (!element) throw new Error('No element to notify')
  act(() => callbacks.get(element)?.([{ isIntersecting }]))
}

describe('StatusBar', () => {
  beforeEach(() => {
    callbacks.clear()
    vi.stubGlobal('IntersectionObserver', MockIntersectionObserver)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('does not start typing until its slot is on screen', () => {
    render(<StatusBar lines={['ONE', 'TWO']} />)

    expect(screen.queryByText('ONE')).not.toBeInTheDocument()

    notify(true)

    expect(screen.getByText('ONE')).toBeInTheDocument()
    expect(screen.getByText('TWO')).toBeInTheDocument()
    expect(screen.getByTestId('status-bar')).toHaveClass('fixed', 'opacity-40')
  })

  it('fades out when its slot leaves and comes back without retyping', () => {
    render(<StatusBar lines={['ONE']} />)
    notify(true)
    const line = screen.getByText('ONE')

    notify(false)

    expect(screen.getByTestId('status-bar')).toHaveClass('opacity-0')

    notify(true)

    expect(screen.getByTestId('status-bar')).toHaveClass('opacity-40')
    expect(screen.getByText('ONE')).toBe(line)
  })

  it('gets out of the way when the next section reaches it', () => {
    render(
      <>
        <section>
          <StatusBar lines={['ONE']} />
        </section>
        <section data-testid='next' />
      </>
    )
    notify(true)

    expect(screen.getByTestId('status-bar')).toHaveClass('opacity-40')

    notify(true, screen.getByTestId('next'))

    expect(screen.getByTestId('status-bar')).toHaveClass('opacity-0')
  })
})
