import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { Avatar } from './Avatar'

describe('Avatar', () => {
  it('shows the image when there is one', () => {
    const { container } = render(
      <Avatar name='Ann Lee' imageUrl='https://example.com/a.png' />
    )

    expect(container.querySelector('img')).toHaveAttribute(
      'src',
      'https://example.com/a.png'
    )
    expect(screen.queryByText('AL')).not.toBeInTheDocument()
  })

  it('falls back to initials', () => {
    render(<Avatar name='Ann Lee' imageUrl={null} />)

    expect(screen.getByText('AL')).toBeInTheDocument()
  })
})
