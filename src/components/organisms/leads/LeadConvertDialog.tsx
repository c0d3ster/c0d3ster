'use client'

import Link from 'next/link'
import { useEffect, useId, useMemo, useState } from 'react'

import {
  useConvertLeadToProjectRequest,
  useGetLeadSiteContent,
} from '@/apiClients/leadApiClient'
import { Toast } from '@/libs/Toast'

import type { Lead } from './leadMapUtils'

import { getConversionImages, PLACEMENT_LABELS } from './leadConversionUtils'

type LeadConvertDialogProps = {
  lead: Pick<Lead, 'id' | 'name'>
  onClose: () => void
}

type Converted = {
  projectRequestId: string
  failedImageUrls: readonly string[]
}

const buttonClass =
  'rounded border border-green-400 bg-green-400/10 px-4 py-2 font-mono text-sm font-bold text-green-400 transition-colors hover:bg-green-400 hover:text-black disabled:cursor-not-allowed disabled:opacity-50'

export const LeadConvertDialog = ({
  lead,
  onClose,
}: LeadConvertDialogProps): React.ReactElement => {
  const titleId = useId()
  const { data, dataState, error } = useGetLeadSiteContent(lead.id)
  const loading = dataState !== 'complete' && !error
  const [convert, { loading: converting }] = useConvertLeadToProjectRequest()
  const images = useMemo(
    () =>
      getConversionImages(
        dataState === 'complete' ? data.lead.siteContent : null
      ),
    [data, dataState]
  )
  // URLs flipped away from their preselected state
  const [flipped, setFlipped] = useState<ReadonlySet<string>>(() => new Set())
  const [converted, setConverted] = useState<Converted | null>(null)
  const isPicked = (url: string, preselected: boolean): boolean =>
    preselected !== flipped.has(url)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && !converting) onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [converting, onClose])

  const toggle = (url: string): void =>
    setFlipped((current) => {
      const next = new Set(current)
      if (next.has(url)) {
        next.delete(url)
      } else {
        next.add(url)
      }
      return next
    })

  const submit = async (): Promise<void> => {
    try {
      const { data: result } = await convert({
        variables: {
          leadId: lead.id,
          images: images
            .filter(({ url, preselected }) => isPicked(url, preselected))
            .map(({ url, placement }) => ({ url, placement })),
        },
      })
      const conversion = result?.convertLeadToProjectRequest
      const projectRequestId = conversion?.lead.projectRequestId
      if (!conversion || !projectRequestId) throw new Error('No request created')
      setConverted({
        projectRequestId,
        failedImageUrls: conversion.failedImageUrls,
      })
      Toast.success('Project request created')
    } catch (error) {
      Toast.error(
        error instanceof Error ? error.message : 'Could not convert. Try again.'
      )
    }
  }

  return (
    <div className='fixed inset-0 z-50 flex items-end justify-center bg-black/70 md:items-center'>
      <section
        role='dialog'
        aria-modal='true'
        aria-labelledby={titleId}
        className='max-h-[calc(100dvh-4.5rem)] w-full space-y-4 overflow-y-auto rounded-t-2xl border border-green-400/40 bg-black p-4 md:max-w-lg md:rounded-2xl'
      >
        <header className='flex items-start gap-3'>
          <h2 id={titleId} className='flex-1 font-mono text-lg font-bold text-green-400'>
            Convert {lead.name} to a project request
          </h2>
          <button
            type='button'
            onClick={onClose}
            disabled={converting}
            aria-label='Close'
            className='font-mono text-xl text-green-300/70 hover:text-green-400'
          >
            ×
          </button>
        </header>

        {converted ? (
          <div className='space-y-3 font-mono text-sm text-green-300'>
            <Link
              href={`/dashboard/project-requests/${converted.projectRequestId}`}
              className='underline hover:text-green-400'
            >
              Open the project request
            </Link>
            {converted.failedImageUrls.length > 0 && (
              <div>
                <p className='text-yellow-400'>These images could not be copied:</p>
                <ul className='list-inside list-disc break-all text-green-300/70'>
                  {converted.failedImageUrls.map((url) => (
                    <li key={url}>{url}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ) : (
          <>
            {loading && (
              <p className='font-mono text-sm text-green-300/70'>Loading site images…</p>
            )}
            {error && (
              <p className='font-mono text-sm text-yellow-400'>
                Could not load site images. The request is created without images.
              </p>
            )}
            {!loading && !error && images.length === 0 && (
              <p className='font-mono text-sm text-green-300/70'>
                No site images found. The request is created without images.
              </p>
            )}
            {images.length > 0 && (
              <ul className='grid grid-cols-2 gap-2 sm:grid-cols-3'>
                {images.map(({ url, alt, placement, preselected }) => (
                  <li key={url}>
                    <label className='block cursor-pointer rounded border border-green-400/30 p-1 has-checked:border-green-400'>
                      {/* eslint-disable-next-line @next/next/no-img-element -- third-party source URL, shown as is */}
                      <img
                        src={url}
                        alt={alt ?? ''}
                        referrerPolicy='no-referrer'
                        loading='lazy'
                        className='h-24 w-full rounded bg-green-950/30 object-contain'
                      />
                      <span className='mt-1 flex items-center gap-1 font-mono text-xs text-green-300'>
                        <input
                          type='checkbox'
                          checked={isPicked(url, preselected)}
                          onChange={() => toggle(url)}
                        />
                        {PLACEMENT_LABELS[placement]}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
            <div className='flex justify-end gap-2'>
              <button
                type='button'
                onClick={() => void submit()}
                disabled={loading || converting}
                className={buttonClass}
              >
                {converting ? 'Converting…' : 'Convert'}
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  )
}
