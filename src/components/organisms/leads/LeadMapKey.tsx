import { STATUS_BADGES } from './leadMapUtils'

type MarkerKeyItem = {
  label: string
  shape: 'circle' | 'ring' | 'diamond'
  // A gradient reads as "this color range" for markers shaded by score or reviews
  fill: string
}

const MARKERS: readonly MarkerKeyItem[] = [
  {
    label: 'pitch (redder and bigger is a worse site)',
    shape: 'circle',
    fill: 'linear-gradient(135deg, #991b1b, #facc15)',
  },
  { label: 'no website', shape: 'diamond', fill: '#22c55e' },
  {
    label: 'dead, parked or social only',
    shape: 'diamond',
    fill: '#3b82f6',
  },
  { label: 'could not check', shape: 'ring', fill: '#f97316' },
  { label: 'not scored', shape: 'circle', fill: '#e5e7eb' },
]

const MarkerSwatch = ({
  shape,
  fill,
}: Omit<MarkerKeyItem, 'label'>): React.ReactElement => {
  if (shape === 'ring') {
    return (
      <span
        aria-hidden
        className='size-3 shrink-0 rounded-full border-[3px]'
        style={{ borderColor: fill }}
      />
    )
  }
  return (
    <span
      aria-hidden
      className={`size-3 shrink-0 ${shape === 'diamond' ? 'scale-90 rotate-45' : 'rounded-full'}`}
      style={{ background: fill }}
    />
  )
}

// What the marker shapes and the small status dots mean
export const LeadMapKey = (): React.ReactElement => (
  <details className='rounded-lg border border-green-400/20 bg-black/60 p-3 font-mono text-xs text-green-300/80'>
    <summary className='cursor-pointer text-green-300/70 uppercase'>
      Map key
    </summary>
    <div className='mt-3 grid gap-4 sm:grid-cols-2'>
      <ul className='space-y-1.5'>
        {MARKERS.map(({ label, shape, fill }) => (
          <li key={label} className='flex items-center gap-2'>
            <MarkerSwatch shape={shape} fill={fill} />
            {label}
          </li>
        ))}
      </ul>
      <div>
        <p className='mb-1.5 text-green-300/60'>Status dot (top right)</p>
        <ul className='grid grid-cols-2 gap-1.5'>
          {STATUS_BADGES.map(({ status, label, color }) => (
            <li key={status} className='flex items-center gap-2'>
              <span
                aria-hidden
                className='size-2.5 shrink-0 rounded-full border border-white'
                style={{ backgroundColor: color }}
              />
              {label}
            </li>
          ))}
        </ul>
      </div>
    </div>
  </details>
)
