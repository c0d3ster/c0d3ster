'use client'

import { useState } from 'react'

import { useGetProjectFiles } from '@/apiClients'
import { Button, Modal } from '@/components/atoms'

import { ProjectFilesList } from './ProjectFilesList'
import { ProjectFileUpload } from './ProjectFileUpload'

type ProjectFilesPanelProps = {
  projectId: string
  isAdmin: boolean
  // An upload or delete can change the site preview or logo shown on the page
  onChangedAction: () => void
}

// One button on the project page. The files open in a modal, since a migrated site can have
// over a hundred.
export const ProjectFilesPanel = ({
  projectId,
  isAdmin,
  onChangedAction,
}: ProjectFilesPanelProps): React.ReactElement => {
  const { data, loading, error, refetch } = useGetProjectFiles(projectId)
  const [showFiles, setShowFiles] = useState(false)
  const [showUpload, setShowUpload] = useState(false)
  const files = data?.projectFiles

  // Download links expire after an hour, and the page may have been open longer
  const handleOpen = (): void => {
    void refetch()
    setShowFiles(true)
  }

  const handleChanged = (): void => {
    void refetch()
    onChangedAction()
  }

  return (
    <>
      <Button size='md' onClick={handleOpen}>
        {files ? `FILES & PHOTOS (${files.length})` : 'FILES & PHOTOS'}
      </Button>

      {showFiles && (
        <Modal
          title='FILES & PHOTOS'
          onClose={() => setShowFiles(false)}
          maxWidthClassName='max-w-3xl'
        >
          {loading && !files && (
            <p className='py-4 text-center font-mono text-xs text-green-400/60'>
              Loading files...
            </p>
          )}
          {error && (
            <p className='py-4 text-center font-mono text-xs text-red-400/60'>
              Failed to load files.
            </p>
          )}
          {files && !error && (
            <div className='max-h-[65vh] overflow-y-auto'>
              <ProjectFilesList
                files={files}
                isAdmin={isAdmin}
                onAddClick={() => setShowUpload(true)}
                onDeletedAction={handleChanged}
              />
            </div>
          )}
        </Modal>
      )}

      {showUpload && (
        <Modal title='UPLOAD FILE' onClose={() => setShowUpload(false)}>
          <ProjectFileUpload
            projectId={projectId}
            onUploadedAction={() => {
              handleChanged()
              setShowUpload(false)
            }}
          />
        </Modal>
      )}
    </>
  )
}
