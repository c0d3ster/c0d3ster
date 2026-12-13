import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { LeadSiteMedia } from './LeadSiteMedia'

type MockResult = { data?: unknown; dataState: 'complete' | 'empty' }

const mockQuery = vi.hoisted(() => ({
  result: { dataState: 'empty' } as MockResult,
}))

vi.mock('@/apiClients/leadApiClient', () => ({
  useGetLeadSiteContent: (): MockResult => mockQuery.result,
}))

const siteContent = {
  siteName: 'Alpha Plumbing',
  tagline: null,
  headline: 'Fast, friendly plumbing',
  about: 'Family owned since 1998.',
  logoUrl: 'https://alpha.example.com/logo.svg',
  heroCandidates: [],
  images: [],
  brandColors: { primary: '#0044aa', secondary: null, accent: 'url(x)', background: null, text: null },
  socials: [
    { platform: 'facebook', url: 'https://facebook.com/alpha' },
    { platform: 'evil', url: 'javascript:alert(1)' },
  ],
  hours: 'Mo-Fr 08:00-17:00',
}

const mockLead = (lead: Record<string, unknown>): void => {
  mockQuery.result = {
    dataState: 'complete',
    data: {
      lead: {
        id: 'lead-1',
        hasLogo: true,
        screenshotUrl: null,
        siteContent: null,
        ...lead,
      },
    },
  }
}

describe('LeadSiteMedia', () => {
  beforeEach(() => {
    mockQuery.result = { dataState: 'empty' }
  })

  it('renders nothing while loading', () => {
    const { container } = render(<LeadSiteMedia leadId='lead-1' />)

    expect(container).toBeEmptyDOMElement()
  })

  it('shows the screenshot, logo, text, hours, socials and safe colors', () => {
    mockLead({ screenshotUrl: 'https://r2.example.com/shot.webp?sig=1', siteContent })

    render(<LeadSiteMedia leadId='lead-1' />)

    expect(screen.getByAltText('Homepage screenshot')).toHaveAttribute(
      'src',
      'https://r2.example.com/shot.webp?sig=1'
    )

    const logo = screen.getByAltText('Alpha Plumbing logo')

    expect(logo).toHaveAttribute('src', 'https://alpha.example.com/logo.svg')
    expect(logo).toHaveAttribute('referrerpolicy', 'no-referrer')
    expect(screen.getByText('Fast, friendly plumbing')).toBeInTheDocument()
    expect(screen.getByText('Family owned since 1998.')).toBeInTheDocument()
    expect(screen.getByText('Mo-Fr 08:00-17:00')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'facebook' })).toHaveAttribute(
      'href',
      'https://facebook.com/alpha'
    )
    expect(screen.queryByRole('link', { name: 'evil' })).not.toBeInTheDocument()
    expect(screen.getByText('primary #0044aa')).toBeInTheDocument()
    expect(screen.queryByText(/url\(x\)/)).not.toBeInTheDocument()
    expect(screen.queryByText(/branding opportunity/)).not.toBeInTheDocument()
  })

  it('flags a site with no logo as a branding opportunity', () => {
    mockLead({ hasLogo: false, siteContent: { ...siteContent, logoUrl: null } })

    render(<LeadSiteMedia leadId='lead-1' />)

    expect(screen.getByText(/branding opportunity/)).toBeInTheDocument()
  })

  it('renders nothing for a lead with no screenshot or site content', () => {
    mockLead({ hasLogo: null })

    const { container } = render(<LeadSiteMedia leadId='lead-1' />)

    expect(container).toBeEmptyDOMElement()
  })
})
