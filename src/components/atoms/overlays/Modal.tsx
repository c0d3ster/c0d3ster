'use client'

import { useEffect, useId } from 'react'
import { createPortal } from 'react-dom'
import { FaTimes } from 'react-icons/fa'

type ModalProps = {
  title: string
  onClose: () => void
  children: React.ReactNode
  maxWidthClassName?: string
}

// Open modals, newest last. Escape closes only the one on top.
const openModals: string[] = []

export const Modal = ({
  title,
  onClose,
  children,
  maxWidthClassName = 'max-w-md',
}: ModalProps) => {
  const id = useId()

  useEffect(() => {
    openModals.push(id)
    return () => {
      openModals.splice(openModals.indexOf(id), 1)
    }
  }, [id])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      if (openModals.at(-1) !== id) return
      // The modal below becomes the top one before its own listener runs
      event.preventDefault()
      onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [id, onClose])

  return createPortal(
    <div className='fixed inset-0 z-50 flex items-center justify-center p-4'>
      <div
        aria-hidden='true'
        data-testid='modal-backdrop'
        onClick={onClose}
        className='absolute inset-0 bg-black/80'
      />
      <div
        role='dialog'
        aria-modal='true'
        aria-label={title}
        className={`relative w-full ${maxWidthClassName} rounded-lg border border-green-400/30 bg-black p-4`}
      >
        <div className='mb-3 flex items-center justify-between'>
          <p className='truncate font-mono text-sm font-bold text-green-400'>
            {title}
          </p>
          <button
            type='button'
            onClick={onClose}
            className='shrink-0 text-green-400/60 hover:text-green-400'
            title='Close'
            aria-label='Close'
          >
            <FaTimes className='size-4' />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body
  )
}
