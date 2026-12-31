'use client'

import { useRef, useState } from 'react'

import { uploadProjectFile, uploadProjectLogo } from '@/apiClients'
import { FilePlacement } from '@/graphql/generated/graphql'

type ProjectFileUploadProps = {
  projectId: string
  onUploadedAction: () => void
}

const PLACEMENT_OPTIONS: { value: FilePlacement; label: string }[] = [
  { value: FilePlacement.Gallery, label: 'Gallery' },
  { value: FilePlacement.Hero, label: 'Hero' },
  {
    value: FilePlacement.SitePreview,
    label: 'Site preview (project page and invoices)',
  },
  { value: FilePlacement.Logo, label: 'Logo (project card)' },
  { value: FilePlacement.Document, label: 'Document' },
  { value: FilePlacement.Other, label: 'Other' },
]

export const ProjectFileUpload = ({
  projectId,
  onUploadedAction,
}: ProjectFileUploadProps) => {
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [caption, setCaption] = useState('')
  const [placement, setPlacement] = useState<FilePlacement>(
    FilePlacement.Gallery
  )
  const [uploadStatus, setUploadStatus] = useState('')
  const [isUploading, setIsUploading] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const resetSelection = () => {
    setSelectedFile(null)
    setCaption('')
    setPlacement(FilePlacement.Gallery)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return

    setSelectedFile(file)
    setUploadStatus('')
  }

  const handleSubmit = async () => {
    if (!selectedFile) return

    try {
      setIsUploading(true)
      setUploadStatus('Uploading file...')

      if (placement === FilePlacement.Logo) {
        // Goes on the project itself, not in its files
        await uploadProjectLogo(projectId, selectedFile)
      } else {
        await uploadProjectFile(projectId, selectedFile, {
          caption: caption.trim() || undefined,
          placement,
        })
      }

      setUploadStatus('File uploaded successfully!')
      resetSelection()
      onUploadedAction()
    } catch (error) {
      setUploadStatus(
        `Error: ${error instanceof Error ? error.message : 'Unknown error'}`
      )
    } finally {
      setIsUploading(false)
    }
  }

  return (
    <div className='space-y-4'>
      <input
        ref={fileInputRef}
        type='file'
        onChange={handleFileSelect}
        disabled={isUploading}
        className='block w-full text-sm text-gray-500 file:mr-4 file:rounded-full file:border-0 file:bg-green-500/20 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-green-400 hover:file:bg-green-500/30'
      />

      {selectedFile && (
        <>
          <p className='truncate font-mono text-sm text-green-300'>
            {selectedFile.name}
          </p>

          <div className='flex flex-col gap-2 sm:flex-row'>
            <input
              type='text'
              value={caption}
              onChange={(event) => setCaption(event.target.value)}
              placeholder='Caption (optional)'
              disabled={isUploading}
              className='flex-1 rounded border border-green-400/30 bg-black/40 px-3 py-2 font-mono text-sm text-green-300 placeholder:text-green-300/40'
            />
            <select
              value={placement}
              onChange={(event) =>
                setPlacement(event.target.value as FilePlacement)
              }
              disabled={isUploading}
              className='min-w-35 shrink-0 rounded border border-green-400/30 bg-black/40 py-2 pr-8 pl-3 font-mono text-sm text-green-300'
            >
              {PLACEMENT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div className='flex justify-center'>
            <button
              type='button'
              onClick={handleSubmit}
              disabled={isUploading}
              className='rounded border border-green-400/30 bg-green-400/10 px-4 py-2 font-mono text-sm text-green-400 hover:bg-green-400 hover:text-black disabled:opacity-50'
            >
              {isUploading ? 'Uploading...' : 'Upload'}
            </button>
          </div>
        </>
      )}

      <div className='h-6 text-center'>
        {uploadStatus && (
          <p
            className={`text-xs ${uploadStatus.startsWith('Error') ? 'text-red-400' : 'text-green-400'}`}
          >
            {uploadStatus}
          </p>
        )}
      </div>
    </div>
  )
}
