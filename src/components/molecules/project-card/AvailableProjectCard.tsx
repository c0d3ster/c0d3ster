'use client'

import Link from 'next/link'
import { useState } from 'react'

import type { Project } from '@/graphql/generated/graphql'

import { generateSlug } from '@/utils'

type AvailableProjectCardProps = {
  project: Project
  onAssignAction: (projectId: string) => Promise<void>
}

export const AvailableProjectCard = ({
  project,
  onAssignAction,
}: AvailableProjectCardProps) => {
  const [isAssigning, setIsAssigning] = useState(false)

  const handleAssign = async () => {
    try {
      setIsAssigning(true)
      await onAssignAction(project.id)
    } catch (error) {
      console.error('Failed to assign to project:', error)
    } finally {
      setIsAssigning(false)
    }
  }

  const clientName = project.client
    ? `${project.client.firstName || ''} ${project.client.lastName || ''}`.trim() ||
      project.client.email ||
      'Unknown Client'
    : 'Unknown Client'

  return (
    <div className='group relative flex h-full min-h-75 min-w-0 cursor-pointer flex-col rounded-lg border border-blue-400/20 bg-black/60 p-4 backdrop-blur-sm transition-all duration-300 hover:border-blue-400/50 hover:bg-blue-400/10'>
      {/* Header */}
      <div className='mb-3 flex items-start justify-between'>
        <h3 className='font-mono text-lg font-bold text-blue-400'>
          {/* Stretched link: the ::after covers the whole card so it is all clickable */}
          <Link
            href={`/projects/${generateSlug(project.projectName || project.title || 'untitled')}`}
            className='group-hover:underline after:absolute after:inset-0 after:content-[""]'
          >
            {project.title}
          </Link>
        </h3>
        <span className='rounded border border-blue-400/30 bg-blue-400/10 px-2 py-1 font-mono text-xs font-bold text-blue-400 uppercase'>
          {project.status}
        </span>
      </div>

      {/* Client Information */}
      <div className='mb-3 rounded border border-blue-400/20 bg-blue-400/5 p-2'>
        <p className='font-mono text-xs text-blue-400'>
          <span className='text-blue-400/60'>Client:</span> {clientName}
        </p>
        <p className='font-mono text-xs text-blue-400/80'>
          {project.client?.email || 'No email available'}
        </p>
      </div>

      {/* Description */}
      <p className='mb-4 line-clamp-3 font-mono text-sm text-blue-300/80'>
        {project.description}
      </p>

      {/* Project Details */}
      <div className='mb-4 flex-1 space-y-2'>
        <div className='flex justify-between font-mono text-xs'>
          <span className='text-blue-300/60'>Type:</span>
          <span className='text-blue-400'>{project.projectType}</span>
        </div>

        {project.priority && (
          <div className='flex justify-between font-mono text-xs'>
            <span className='text-blue-300/60'>Priority:</span>
            <span className='text-blue-400'>{project.priority}</span>
          </div>
        )}

        {project.budget && (
          <div className='flex justify-between font-mono text-xs'>
            <span className='text-blue-300/60'>Budget:</span>
            <span className='text-blue-400'>${project.budget}</span>
          </div>
        )}

        {/* Tech Stack */}
        {project.techStack && project.techStack.length > 0 && (
          <div className='space-y-1'>
            <span className='font-mono text-xs text-blue-300/60'>
              Tech Stack:
            </span>
            <div className='flex flex-wrap gap-1'>
              {(project.techStack ?? [])
                .filter((t): t is string => Boolean(t))
                .slice(0, 3)
                .map((tech: string) => (
                  <span
                    key={tech}
                    className='rounded bg-blue-400/20 px-2 py-1 font-mono text-xs text-blue-400'
                  >
                    {tech}
                  </span>
                ))}
              {(project.techStack?.filter(Boolean).length ?? 0) > 3 && (
                <span className='rounded bg-blue-400/10 px-2 py-1 font-mono text-xs text-blue-400/60'>
                  +{(project.techStack?.filter(Boolean).length ?? 0) - 3}
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      {project.internalNotes && (
        <p className='mb-4 line-clamp-2 rounded border border-yellow-400/20 bg-yellow-400/5 p-2 font-mono text-xs text-yellow-300/80'>
          <span className='text-yellow-300/60'>Internal: </span>
          {project.internalNotes}
        </p>
      )}

      {/* Assign Button */}
      <button
        type='button'
        onClick={handleAssign}
        disabled={isAssigning}
        className='relative z-10 w-full cursor-pointer rounded border border-blue-400/30 bg-blue-400/10 px-4 py-3 font-mono text-sm font-bold text-blue-400 transition-all duration-300 hover:bg-blue-400 hover:text-black disabled:opacity-50'
      >
        {isAssigning ? 'ASSIGNING...' : '🚀 ASSIGN TO ME'}
      </button>
    </div>
  )
}
