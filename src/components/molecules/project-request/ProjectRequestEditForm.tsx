'use client'

import { useState } from 'react'

import type {
  ProjectFeature,
  ProjectRequestDisplayFragment,
} from '@/graphql/generated/graphql'

import { useUpdateProjectRequest } from '@/apiClients/projectRequestApiClient'
import { Button } from '@/components/atoms'
import { Toast } from '@/libs/Toast'
import { projectFeatureOptions, projectRequestSchema } from '@/validations'

import {
  FieldError,
  inputClassName,
  labelClassName,
} from './projectRequestFormShared'

const scopeSchema = projectRequestSchema.pick({
  description: true,
  features: true,
  budget: true,
  timeline: true,
  additionalInfo: true,
})

type ScopeErrors = Partial<Record<keyof typeof scopeSchema.shape, string>>

type ProjectRequestEditFormProps = {
  request: Pick<
    ProjectRequestDisplayFragment,
    | 'id'
    | 'projectName'
    | 'projectType'
    | 'description'
    | 'features'
    | 'budget'
    | 'timeline'
    | 'additionalInfo'
  >
  onClose: () => void
}

// Admin edit of what the client will see and agree to, e.g. the scope of a converted lead
export const ProjectRequestEditForm = ({
  request,
  onClose,
}: ProjectRequestEditFormProps): React.ReactElement => {
  const [description, setDescription] = useState(request.description)
  const [features, setFeatures] = useState<readonly ProjectFeature[]>(
    request.features ?? []
  )
  const [budget, setBudget] = useState(request.budget?.toString() ?? '')
  const [timeline, setTimeline] = useState(request.timeline ?? '')
  const [additionalInfo, setAdditionalInfo] = useState(
    request.additionalInfo ?? ''
  )
  const [errors, setErrors] = useState<ScopeErrors>({})
  const [updateRequest, { loading }] = useUpdateProjectRequest()

  const toggleFeature = (feature: ProjectFeature): void =>
    setFeatures((current) =>
      current.includes(feature)
        ? current.filter((value) => value !== feature)
        : [...current, feature])

  const save = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault()
    const result = scopeSchema.safeParse({
      description: description.trim(),
      features,
      budget: budget.trim(),
      timeline: timeline.trim(),
      additionalInfo: additionalInfo.trim(),
    })
    if (!result.success) {
      const { fieldErrors } = result.error.flatten()
      setErrors({
        description: fieldErrors.description?.[0],
        budget: fieldErrors.budget?.[0],
        timeline: fieldErrors.timeline?.[0],
        additionalInfo: fieldErrors.additionalInfo?.[0],
      })
      return
    }
    setErrors({})

    try {
      await updateRequest({
        variables: {
          id: request.id,
          input: {
            projectName: request.projectName,
            projectType: request.projectType,
            description: result.data.description,
            // Approval fills in the type's defaults for null but not for an emptied list, so null
            // only stays null while nothing was ever picked
            features: features.length > 0 || request.features ? features : null,
            // null clears a field; leaving it out would keep the old value
            budget: result.data.budget ? Number(result.data.budget) : null,
            timeline: result.data.timeline || null,
            additionalInfo: result.data.additionalInfo || null,
          },
        },
      })
      Toast.success('Project request updated')
      onClose()
    } catch (error) {
      Toast.error(
        error instanceof Error ? error.message : 'Could not save. Try again.'
      )
    }
  }

  return (
    <form
      onSubmit={save}
      noValidate
      className='space-y-4 rounded-lg border border-green-400/20 bg-black/60 p-4'
    >
      <div>
        <label htmlFor='edit-description' className={labelClassName}>
          DESCRIPTION *
        </label>
        <textarea
          id='edit-description'
          rows={5}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          className={inputClassName}
        />
        <FieldError error={errors.description} />
      </div>

      <fieldset>
        <legend className={labelClassName}>FEATURES</legend>
        <div className='mt-2 grid gap-3 sm:grid-cols-2'>
          {projectFeatureOptions.map(({ value, label }) => (
            <label
              key={value}
              className='flex items-center space-x-3 font-mono text-sm text-green-300'
            >
              <input
                type='checkbox'
                checked={features.includes(value)}
                onChange={() => toggleFeature(value)}
                className='size-4 rounded border-green-400/30 bg-black/50 text-green-400 focus:ring-green-400/30'
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className='grid gap-2 md:grid-cols-2'>
        <div>
          <label htmlFor='edit-budget' className={labelClassName}>
            BUDGET (USD)
          </label>
          <input
            id='edit-budget'
            type='number'
            min='0'
            value={budget}
            onChange={(event) => setBudget(event.target.value)}
            className={inputClassName}
          />
          <FieldError error={errors.budget} />
        </div>
        <div>
          <label htmlFor='edit-timeline' className={labelClassName}>
            TIMELINE
          </label>
          <input
            id='edit-timeline'
            type='text'
            value={timeline}
            onChange={(event) => setTimeline(event.target.value)}
            className={inputClassName}
          />
          <FieldError error={errors.timeline} />
        </div>
      </div>

      <div>
        <label htmlFor='edit-additional-info' className={labelClassName}>
          ADDITIONAL INFORMATION
        </label>
        <textarea
          id='edit-additional-info'
          rows={6}
          value={additionalInfo}
          onChange={(event) => setAdditionalInfo(event.target.value)}
          className={inputClassName}
        />
        <p className='mt-1 font-mono text-xs text-green-300/60'>
          The client can read everything here once they claim the request.
        </p>
        <FieldError error={errors.additionalInfo} />
      </div>

      <div className='flex justify-end space-x-4'>
        <Button type='button' onClick={onClose} disabled={loading}>
          CANCEL
        </Button>
        <Button type='submit' disabled={loading}>
          {loading ? 'SAVING...' : 'SAVE CHANGES'}
        </Button>
      </div>
    </form>
  )
}
