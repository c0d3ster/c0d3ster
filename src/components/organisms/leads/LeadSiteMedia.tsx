'use client'

import { useGetLeadSiteContent } from '@/apiClients/leadApiClient'

import { getBrandColorSwatches, toHttpUrl } from './leadSiteUtils'

type LeadSiteMediaProps = {
  leadId: string
}

const headingClass = 'mb-1 font-mono text-xs text-green-300/70 uppercase'

/**
 * The lead's homepage screenshot and what inspection found on its site. Images load from the
 * presigned screenshot URL or the site's own URLs; nothing is proxied.
 */
export const LeadSiteMedia = ({
  leadId,
}: LeadSiteMediaProps): React.ReactElement | null => {
  const { data, dataState } = useGetLeadSiteContent(leadId)
  if (dataState !== 'complete') return null

  const { screenshotUrl, hasLogo, siteContent } = data.lead
  const logoUrl = toHttpUrl(siteContent?.logoUrl)
  const socials = (siteContent?.socials ?? []).flatMap(({ platform, url }) => {
    const href = toHttpUrl(url)
    return href ? [{ platform, href }] : []
  })
  const swatches = getBrandColorSwatches(siteContent?.brandColors)
  const headline = siteContent?.headline ?? siteContent?.tagline

  if (!screenshotUrl && !siteContent && hasLogo !== false) return null

  return (
    <div className='space-y-3' data-testid='lead-site-media'>
      {screenshotUrl && (
        // eslint-disable-next-line @next/next/no-img-element -- presigned R2 URL that expires
        <img
          src={screenshotUrl}
          alt='Homepage screenshot'
          loading='lazy'
          className='max-h-64 w-full rounded border border-green-400/30 object-cover object-top'
        />
      )}

      {hasLogo === false && (
        <p className='rounded border border-yellow-400/50 bg-yellow-400/10 px-3 py-2 font-mono text-xs text-yellow-300'>
          No logo on the site: a branding opportunity.
        </p>
      )}

      {(logoUrl || headline) && (
        <div className='flex items-center gap-3'>
          {logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element -- third-party source URL; SVG only renders through img
            <img
              src={logoUrl}
              alt={`${siteContent?.siteName ?? 'Site'} logo`}
              referrerPolicy='no-referrer'
              loading='lazy'
              className='size-12 shrink-0 rounded bg-green-950/30 object-contain'
            />
          )}
          {headline && (
            <p className='font-mono text-sm font-bold wrap-break-word text-green-300'>
              {headline}
            </p>
          )}
        </div>
      )}

      {siteContent?.about && (
        <div>
          <h3 className={headingClass}>About</h3>
          <p className='line-clamp-6 font-mono text-xs wrap-break-word whitespace-pre-line text-green-300/80'>
            {siteContent.about}
          </p>
        </div>
      )}

      {siteContent?.hours && (
        <div>
          <h3 className={headingClass}>Hours</h3>
          <p className='font-mono text-xs whitespace-pre-line text-green-300/80'>
            {siteContent.hours}
          </p>
        </div>
      )}

      {socials.length > 0 && (
        <div>
          <h3 className={headingClass}>Socials</h3>
          <ul className='flex flex-wrap gap-2 font-mono text-xs'>
            {socials.map(({ platform, href }) => (
              <li key={href}>
                <a
                  href={href}
                  target='_blank'
                  rel='noopener noreferrer'
                  className='text-green-400 underline underline-offset-2 hover:text-green-300'
                >
                  {platform}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}

      {swatches.length > 0 && (
        <div>
          <h3 className={headingClass}>Brand colors</h3>
          <ul className='flex flex-wrap gap-2 font-mono text-xs text-green-300/80'>
            {swatches.map(({ name, value }) => (
              <li key={name} className='flex items-center gap-1'>
                <span
                  aria-hidden='true'
                  className='inline-block size-4 rounded border border-green-400/30'
                  style={{ backgroundColor: value }}
                />
                {name} {value}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
