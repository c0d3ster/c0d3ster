import type { GetLeadSiteContentQuery } from '@/graphql/generated/graphql'

import { FilePlacement } from '@/graphql/generated/graphql'

// Only the image fields; the query also carries text the sheet shows
type SiteContent = Pick<
  NonNullable<NonNullable<GetLeadSiteContentQuery['lead']>['siteContent']>,
  'logoUrl' | 'heroCandidates' | 'images'
>

type ConversionImage ={
  url: string
  alt: string | null
  placement: FilePlacement
  preselected: boolean
}

/**
 * The images Convert offers: the logo and the hero candidates (first one preselected), then the
 * site's photos as gallery images. Icons are left out and each URL is offered once.
 */
export const getConversionImages = (
  content: SiteContent | null | undefined
): ConversionImage[] => {
  if (!content) return []
  const images: ConversionImage[] = []
  const seen = new Set<string>()
  const add = (image: ConversionImage): void => {
    if (seen.has(image.url)) return
    seen.add(image.url)
    images.push(image)
  }
  const altFor = (url: string): string | null =>
    content.images.find((image) => image.url === url)?.alt ?? null

  if (content.logoUrl) {
    add({
      url: content.logoUrl,
      alt: altFor(content.logoUrl),
      placement: FilePlacement.Logo,
      preselected: true,
    })
  }
  content.heroCandidates.forEach((url, index) =>
    add({
      url,
      alt: altFor(url),
      placement: FilePlacement.Hero,
      preselected: index === 0,
    }))
  content.images
    .filter(({ kind }) => kind === 'photo')
    .forEach(({ url, alt }) =>
      add({
        url,
        alt: alt ?? null,
        placement: FilePlacement.Gallery,
        preselected: false,
      }))
  return images
}

export const PLACEMENT_LABELS: Partial<Record<FilePlacement, string>> = {
  [FilePlacement.Logo]: 'Logo',
  [FilePlacement.Hero]: 'Hero',
  [FilePlacement.Gallery]: 'Gallery',
}
