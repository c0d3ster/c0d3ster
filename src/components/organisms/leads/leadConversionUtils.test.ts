import { describe, expect, it } from 'vitest'

import { FilePlacement } from '@/graphql/generated/graphql'

import { getConversionImages } from './leadConversionUtils'

describe('getConversionImages', () => {
  it('offers nothing without site content', () => {
    expect(getConversionImages(null)).toEqual([])
  })

  it('preselects the logo and first hero, then offers photos as gallery images', () => {
    const images = getConversionImages({
      siteName: 'Alpha',
      logoUrl: 'https://a.example.com/logo.png',
      heroCandidates: ['https://a.example.com/h1.jpg', 'https://a.example.com/h2.jpg'],
      images: [
        { url: 'https://a.example.com/logo.png', alt: 'Alpha logo', kind: 'logo' },
        { url: 'https://a.example.com/h1.jpg', alt: null, kind: 'photo' },
        { url: 'https://a.example.com/van.jpg', alt: 'Our van', kind: 'photo' },
        { url: 'https://a.example.com/icon.svg', alt: null, kind: 'icon' },
      ],
    })

    expect(images).toEqual([
      {
        url: 'https://a.example.com/logo.png',
        alt: 'Alpha logo',
        placement: FilePlacement.Logo,
        preselected: true,
      },
      {
        url: 'https://a.example.com/h1.jpg',
        alt: null,
        placement: FilePlacement.Hero,
        preselected: true,
      },
      {
        url: 'https://a.example.com/h2.jpg',
        alt: null,
        placement: FilePlacement.Hero,
        preselected: false,
      },
      {
        url: 'https://a.example.com/van.jpg',
        alt: 'Our van',
        placement: FilePlacement.Gallery,
        preselected: false,
      },
    ])
  })
})
