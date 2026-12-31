type AvatarProps = {
  name: string
  /** A logo or account picture. Without one, the initials show */
  imageUrl?: string | null
}

export const Avatar = ({
  name,
  imageUrl,
}: AvatarProps): React.ReactElement => {
  if (imageUrl) {
    return (
      <img
        src={imageUrl}
        alt=''
        className='h-8 w-10 shrink-0 object-contain'
      />
    )
  }

  const initials = name
    .split(' ')
    .map((word) => word[0] ?? '')
    .slice(0, 2)
    .join('')
    .toUpperCase()

  return (
    // Same width as an image, so names next to stacked avatars line up
    <span className='flex w-10 shrink-0 justify-center'>
      <span className='flex size-8 items-center justify-center rounded-full border border-green-400/20 bg-green-400/10 font-mono text-sm text-green-400'>
        {initials || '?'}
      </span>
    </span>
  )
}
