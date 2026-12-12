'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { z } from 'zod'

import type { ProjectFeature } from '@/graphql/generated/graphql'
import type { ProjectRequestData } from '@/validations'

import {
  useCreateProjectRequest,
  useCreateProjectRequestOnBehalf,
  useInferProjectDetails,
} from '@/apiClients'
import { ProjectType } from '@/graphql/generated/graphql'
import { Toast } from '@/libs/Toast'
import {
  getDefaultFeaturesForProjectType,
  projectDescriptionSchema,
  projectRequestSchema,
} from '@/validations'

import type { FieldErrors } from './projectRequestFormShared'

import { ProjectRequestDescribeStep } from './ProjectRequestDescribeStep'
import { ProjectRequestReviewStep } from './ProjectRequestReviewStep'

type Step = 'describe' | 'review'

const STEP_LABELS: Record<Step, string> = {
  describe: 'STEP 1 OF 2: DESCRIBE',
  review: 'STEP 2 OF 2: REVIEW',
}

// Fields in on-screen order, so the first invalid one gets focus
const FIELD_ORDER: readonly (keyof ProjectRequestData)[] = [
  'projectName',
  'description',
  'title',
  'overview',
  'projectType',
  'budget',
  'timeline',
  'contactPreference',
  'additionalInfo',
]

const collectErrors = (
  issues: readonly { path: PropertyKey[]; message: string }[]
): FieldErrors => {
  const errors: FieldErrors = {}
  for (const issue of issues) {
    const key = FIELD_ORDER.find((name) => name === issue.path[0])
    // Only keep the first error per field
    if (key && !errors[key]) errors[key] = issue.message
  }
  return errors
}

const errorMessage = (error: unknown, fallback: string): string =>
  error instanceof Error && error.message ? error.message : fallback

const clientEmailSchema = z.email('Enter a valid client email')

type ProjectRequestFormProps = {
  // Admin mode: creates the request for a client and emails them a claim link
  onBehalf?: boolean
}

export const ProjectRequestForm = ({
  onBehalf = false,
}: ProjectRequestFormProps = {}) => {
  const router = useRouter()
  const [clientEmail, setClientEmail] = useState('')
  const [clientEmailError, setClientEmailError] = useState<string>()
  const [createProjectRequestOnBehalf] = useCreateProjectRequestOnBehalf()
  const [step, setStep] = useState<Step>('describe')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [createProjectRequest] = useCreateProjectRequest()
  const [inferProjectDetails, { loading: isAnalyzing }] =
    useInferProjectDetails()
  const [suggestionStatus, setSuggestionStatus] = useState<
    'applied' | 'unavailable'
  >('applied')
  // The name + description the current suggestions were generated from, so going back and
  // forward without editing them does not call the model again or overwrite the user's edits
  const [analyzedKey, setAnalyzedKey] = useState<string | null>(null)

  // Refs for form fields to enable focusing
  const fieldRefs = useRef<Record<string, HTMLElement | null>>({})
  const registerField = (field: string) => (el: HTMLElement | null) => {
    fieldRefs.current[field] = el
  }

  const [formData, setFormData] = useState<ProjectRequestData>(() => ({
    projectName: '',
    title: '',
    overview: '',
    description: '',
    projectType: ProjectType.Website,
    budget: '',
    timeline: '',
    contactPreference: 'email',
    additionalInfo: '',
    features: getDefaultFeaturesForProjectType(ProjectType.Website),
  }))

  // Start each step on its first field
  useEffect(() => {
    const first = onBehalf ? 'clientEmail' : 'projectName'
    fieldRefs.current[step === 'describe' ? first : 'title']?.focus()
  }, [step, onBehalf])

  const validateClientEmail = (): string | null => {
    if (!onBehalf) return null
    const result = clientEmailSchema.safeParse(clientEmail.trim())
    if (result.success) return result.data
    setClientEmailError(result.error.issues[0]?.message)
    fieldRefs.current.clientEmail?.focus()
    return null
  }

  const focusFirstError = (validationErrors: FieldErrors) => {
    const field = FIELD_ORDER.find(
      (name) => validationErrors[name] && fieldRefs.current[name]
    )
    if (!field) return

    fieldRefs.current[field]?.focus()
    fieldRefs.current[field]?.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
    })
  }

  const handleInputChange = (
    field: keyof ProjectRequestData,
    value: string
  ) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
    }))
    // Clear error when user starts typing
    if (errors[field]) {
      setErrors((prev) => ({
        ...prev,
        [field]: '',
      }))
    }
  }

  const handleProjectTypeChange = (projectType: ProjectType) => {
    setFormData((prev) => ({
      ...prev,
      projectType,
      features: getDefaultFeaturesForProjectType(projectType),
    }))
    if (errors.projectType) {
      setErrors((prev) => ({
        ...prev,
        projectType: '',
      }))
    }
  }

  const handleFeatureChange = (feature: ProjectFeature, checked: boolean) => {
    setFormData((prev) => {
      const current = prev.features ?? []
      return {
        ...prev,
        features: checked
          ? [...current, feature]
          : current.filter((f) => f !== feature),
      }
    })
  }

  // Step 1 -> 2: validate name + description, then ask the model for type, title, and features
  const handleNext = async () => {
    setErrors({})
    if (onBehalf && !validateClientEmail()) return

    const result = projectDescriptionSchema.safeParse(formData)
    if (!result.success) {
      const validationErrors = collectErrors(result.error.issues)
      setErrors(validationErrors)
      focusFirstError(validationErrors)
      return
    }

    const key = `${result.data.projectName.trim()}\n${result.data.description.trim()}`
    if (key === analyzedKey) {
      setStep('review')
      return
    }

    try {
      const response = await inferProjectDetails({
        variables: {
          input: {
            projectName: result.data.projectName,
            description: result.data.description,
          },
        },
      })

      const suggestion = response.data?.inferProjectDetails
      if (!suggestion) {
        throw new Error('No suggestion returned')
      }

      setFormData((prev) => ({
        ...prev,
        projectType: suggestion.projectType,
        title: suggestion.title,
        overview: suggestion.overview,
        features: [...suggestion.features],
      }))
      setSuggestionStatus('applied')
    } catch {
      // Never block the request on the suggestion: fall back to the type defaults
      setFormData((prev) => ({
        ...prev,
        features: getDefaultFeaturesForProjectType(prev.projectType),
      }))
      setSuggestionStatus('unavailable')
      Toast.warning('Could not generate suggestions. Choose your options below.')
    }

    setAnalyzedKey(key)
    setStep('review')
  }

  const handleSubmit = async () => {
    setIsSubmitting(true)
    setErrors({})

    try {
      // Validate form data
      const result = projectRequestSchema.safeParse(formData)
      if (!result.success) {
        const validationErrors = collectErrors(result.error.issues)
        setErrors(validationErrors)
        focusFirstError(validationErrors)
        return
      }
      const validatedData = result.data
      const budget = validatedData.budget
        ? Number.parseFloat(validatedData.budget)
        : undefined

      if (onBehalf) {
        const email = validateClientEmail()
        if (!email) {
          setStep('describe')
          return
        }
        const { data } = await createProjectRequestOnBehalf({
          variables: { input: { ...validatedData, budget, clientEmail: email } },
        })
        const created = data?.createProjectRequestOnBehalf
        if (!created) throw new Error('Failed to create request')
        Toast.success(`Request created and claim email sent to ${email}`)
        router.push(`/dashboard/project-requests/${created.id}`)
        return
      }

      // Submit via GraphQL
      const graphqlResult = await createProjectRequest({
        variables: {
          input: {
            ...validatedData,
            budget,
          },
        },
      })

      if (graphqlResult.data?.createProjectRequest) {
        Toast.success('Project request submitted successfully!')
        router.push('/dashboard')
      } else {
        throw new Error('Failed to submit request')
      }
    } catch (error: unknown) {
      Toast.error(errorMessage(error, 'Failed to submit request'))
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    // Enter in a field submits the form, which should advance step 1, not submit the request
    return step === 'describe' ? handleNext() : handleSubmit()
  }

  return (
    <form onSubmit={handleFormSubmit} className='space-y-8'>
      <p className='font-mono text-xs tracking-widest text-green-300/60'>
        {STEP_LABELS[step]}
      </p>

      {step === 'describe' ? (
        <ProjectRequestDescribeStep
          formData={formData}
          errors={errors}
          isAnalyzing={isAnalyzing}
          registerField={registerField}
          onChange={handleInputChange}
          onCancel={() => router.back()}
          clientEmail={
            onBehalf
              ? {
                  value: clientEmail,
                  error: clientEmailError,
                  onChange: (value) => {
                    setClientEmail(value)
                    setClientEmailError(undefined)
                  },
                }
              : undefined
          }
        />
      ) : (
        <ProjectRequestReviewStep
          formData={formData}
          errors={errors}
          isSubmitting={isSubmitting}
          suggestionStatus={suggestionStatus}
          registerField={registerField}
          onChange={handleInputChange}
          onProjectTypeChange={handleProjectTypeChange}
          onFeatureChange={handleFeatureChange}
          onBack={() => setStep('describe')}
        />
      )}
    </form>
  )
}
