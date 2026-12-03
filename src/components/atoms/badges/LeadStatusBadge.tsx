type LeadStatusBadgeProps = {
  label: string
  // Border color for statuses that carry a map badge
  color?: string
}

export const LeadStatusBadge = ({
  label,
  color,
}: LeadStatusBadgeProps): React.ReactElement => (
  <span
    className='rounded border border-green-400/20 px-1.5 font-mono text-[10px] text-green-300/80 uppercase'
    style={color ? { borderColor: color } : undefined}
  >
    {label}
  </span>
)
