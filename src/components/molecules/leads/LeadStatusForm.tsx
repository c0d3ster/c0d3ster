'use client'

import { useId, useState } from 'react'

type StatusOption<TStatus extends string> = {
  value: TStatus
  label: string
}

type LeadStatusFormProps<TStatus extends string> = {
  status: TStatus
  options: readonly StatusOption<TStatus>[]
  saving: boolean
  // Resolves true once saved, which clears the note
  onSave: (status: TStatus, note: string | null) => Promise<boolean>
}

// A status tap saves the typed note with it; Save note keeps the current status
export const LeadStatusForm = <TStatus extends string>({
  status,
  options,
  saving,
  onSave,
}: LeadStatusFormProps<TStatus>): React.ReactElement => {
  const noteId = useId()
  const [note, setNote] = useState('')
  const trimmed = note.trim()

  const save = async (nextStatus: TStatus): Promise<void> => {
    // Nothing to send when the status is unchanged and there is no note
    if (nextStatus === status && !trimmed) return
    if (await onSave(nextStatus, trimmed || null)) setNote('')
  }

  return (
    <div className='space-y-3'>
      <fieldset>
        <legend className='mb-2 font-mono text-xs text-green-300/70 uppercase'>
          Status
        </legend>
        <div className='flex flex-wrap gap-2'>
          {options.map(({ value, label }) => {
            const isCurrent = value === status
            return (
              <button
                key={value}
                type='button'
                aria-pressed={isCurrent}
                disabled={saving}
                onClick={() => void save(value)}
                className={`rounded border px-3 py-2 font-mono text-xs transition-colors disabled:opacity-50 ${isCurrent ? 'border-green-400 bg-green-400 text-black' : 'border-green-400/30 text-green-300 hover:border-green-400'}`}
              >
                {label}
              </button>
            )
          })}
        </div>
      </fieldset>
      <div>
        <label
          htmlFor={noteId}
          className='mb-1 block font-mono text-xs text-green-300/70 uppercase'
        >
          Note
        </label>
        <textarea
          id={noteId}
          rows={2}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder='Talked to the owner, call back Friday'
          className='w-full rounded border border-green-400/30 bg-black/60 p-2 font-mono text-sm text-green-300 placeholder:text-green-300/30 focus:border-green-400 focus:outline-none'
        />
        <button
          type='button'
          disabled={saving || !trimmed}
          onClick={() => void save(status)}
          className='mt-2 rounded border border-green-400 px-3 py-2 font-mono text-xs text-green-400 transition-colors hover:bg-green-400 hover:text-black disabled:cursor-not-allowed disabled:opacity-50'
        >
          Save note
        </button>
      </div>
    </div>
  )
}
