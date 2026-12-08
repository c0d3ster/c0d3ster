'use client'

import { useId, useState } from 'react'

type StatusOption<TStatus extends string> = {
  value: TStatus
  label: string
}

// Picking this status asks for a date first instead of saving straight away
type FollowUpConfig<TStatus extends string> = {
  status: TStatus
  // date and time input values, in local time
  defaultDate: string
  defaultTime: string
  onSave: (date: string, time: string, note: string | null) => Promise<boolean>
}

type LeadStatusFormProps<TStatus extends string> = {
  status: TStatus
  options: readonly StatusOption<TStatus>[]
  saving: boolean
  // Resolves true once saved, which clears the note
  onSave: (status: TStatus, note: string | null) => Promise<boolean>
  followUp?: FollowUpConfig<TStatus>
}

const INPUT_CLASS =
  'w-full rounded border border-green-400/30 bg-black/60 p-2 font-mono text-sm text-green-300 [color-scheme:dark] focus:border-green-400 focus:outline-none'
const LABEL_CLASS = 'mb-1 block font-mono text-xs text-green-300/70 uppercase'

// A status tap saves the typed note with it; Save note keeps the current status
export const LeadStatusForm = <TStatus extends string>({
  status,
  options,
  saving,
  onSave,
  followUp,
}: LeadStatusFormProps<TStatus>): React.ReactElement => {
  const noteId = useId()
  const dateId = useId()
  const timeId = useId()
  const [note, setNote] = useState('')
  const [pickingFollowUp, setPickingFollowUp] = useState(false)
  const [date, setDate] = useState(followUp?.defaultDate ?? '')
  const [time, setTime] = useState(followUp?.defaultTime ?? '')
  const trimmed = note.trim()

  const save = async (nextStatus: TStatus): Promise<void> => {
    if (followUp && nextStatus === followUp.status) {
      setDate(followUp.defaultDate)
      setTime(followUp.defaultTime)
      setPickingFollowUp(true)
      return
    }
    setPickingFollowUp(false)
    // Nothing to send when the status is unchanged and there is no note
    if (nextStatus === status && !trimmed) return
    if (await onSave(nextStatus, trimmed || null)) setNote('')
  }

  // Keeps the current status, follow up included, and its date
  const saveNote = async (): Promise<void> => {
    if (!trimmed) return
    if (await onSave(status, trimmed)) setNote('')
  }

  const saveFollowUp = async (): Promise<void> => {
    if (!followUp || !date) return
    if (await followUp.onSave(date, time, trimmed || null)) {
      setNote('')
      setPickingFollowUp(false)
    }
  }

  return (
    <div className='space-y-3'>
      <fieldset>
        <legend className='mb-2 font-mono text-xs text-green-300/70 uppercase'>
          Status
        </legend>
        <div className='flex flex-wrap gap-2'>
          {options.map(({ value, label }) => {
            const isCurrent = pickingFollowUp
              ? value === followUp?.status
              : value === status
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
      {pickingFollowUp && followUp && (
        <div className='rounded border border-teal-400/40 bg-teal-400/5 p-3'>
          <div className='grid grid-cols-2 gap-2'>
            <div>
              <label htmlFor={dateId} className={LABEL_CLASS}>
                Follow up on
              </label>
              <input
                id={dateId}
                type='date'
                required
                value={date}
                onChange={(event) => setDate(event.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor={timeId} className={LABEL_CLASS}>
                At
              </label>
              <input
                id={timeId}
                type='time'
                value={time}
                onChange={(event) => setTime(event.target.value)}
                className={INPUT_CLASS}
              />
            </div>
          </div>
          <div className='mt-2 flex flex-wrap gap-2'>
            <button
              type='button'
              disabled={saving || !date}
              onClick={() => void saveFollowUp()}
              className='rounded border border-teal-400 bg-teal-400/10 px-3 py-2 font-mono text-xs font-bold text-teal-300 transition-colors hover:bg-teal-400 hover:text-black disabled:cursor-not-allowed disabled:opacity-50'
            >
              Save follow up
            </button>
            <button
              type='button'
              disabled={saving}
              onClick={() => setPickingFollowUp(false)}
              className='rounded border border-green-400/30 px-3 py-2 font-mono text-xs text-green-300/70 hover:border-green-400'
            >
              Cancel
            </button>
          </div>
        </div>
      )}
      <div>
        <label htmlFor={noteId} className={LABEL_CLASS}>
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
        {!pickingFollowUp && (
          <button
            type='button'
            disabled={saving || !trimmed}
            onClick={() => void saveNote()}
            className='mt-2 rounded border border-green-400 px-3 py-2 font-mono text-xs text-green-400 transition-colors hover:bg-green-400 hover:text-black disabled:cursor-not-allowed disabled:opacity-50'
          >
            Save note
          </button>
        )}
      </div>
    </div>
  )
}
