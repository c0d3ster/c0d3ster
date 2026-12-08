import type { LayerSpecification, StyleSpecification } from 'maplibre-gl'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { isStyleSpecification, themeMapStyle } from './mapTheme'

const makeStyle = (layers: LayerSpecification[]): StyleSpecification => ({
  version: 8,
  sources: {},
  layers,
})

const getLayer = (
  style: StyleSpecification,
  id: string
): LayerSpecification | undefined => style.layers.find((layer) => layer.id === id)

describe('themeMapStyle', () => {
  it('paints the background black', (): void => {
    const style = themeMapStyle(
      makeStyle([
        {
          id: 'background',
          type: 'background',
          paint: { 'background-color': 'rgb(12,12,12)' },
        },
      ])
    )

    expect(getLayer(style, 'background')).toMatchObject({
      paint: { 'background-color': '#000000' },
    })
  })

  it('recolors fills and keeps their other paint properties', (): void => {
    const style = themeMapStyle(
      makeStyle([
        {
          id: 'water',
          type: 'fill',
          source: 'openmaptiles',
          paint: { 'fill-color': 'rgb(27,27,29)', 'fill-antialias': false },
        },
        {
          id: 'building',
          type: 'fill',
          source: 'openmaptiles',
          paint: { 'fill-color': 'rgb(10,10,10)' },
        },
      ])
    )

    expect(getLayer(style, 'water')).toMatchObject({
      paint: { 'fill-color': '#04150d', 'fill-antialias': false },
    })
    expect(getLayer(style, 'building')).toMatchObject({
      paint: { 'fill-color': '#07110a', 'fill-outline-color': '#0d2416' },
    })
  })

  it('recolors road lines by class and blacks out casings', (): void => {
    const style = themeMapStyle(
      makeStyle([
        {
          id: 'highway_minor',
          type: 'line',
          source: 'openmaptiles',
          paint: { 'line-color': '#181818', 'line-opacity': 0.9 },
        },
        {
          id: 'highway_motorway_inner',
          type: 'line',
          source: 'openmaptiles',
          paint: { 'line-color': '#000' },
        },
        {
          id: 'highway_major_casing',
          type: 'line',
          source: 'openmaptiles',
          paint: { 'line-color': 'rgba(60,60,60,0.8)' },
        },
      ])
    )

    expect(getLayer(style, 'highway_minor')).toMatchObject({
      paint: { 'line-color': '#0e2a18', 'line-opacity': 0.9 },
    })
    expect(getLayer(style, 'highway_motorway_inner')).toMatchObject({
      paint: { 'line-color': '#17613a' },
    })
    expect(getLayer(style, 'highway_major_casing')).toMatchObject({
      paint: { 'line-color': '#000000' },
    })
  })

  it('gives labels green text with a black halo', (): void => {
    const style = themeMapStyle(
      makeStyle([
        {
          id: 'place_city',
          type: 'symbol',
          source: 'openmaptiles',
          paint: { 'text-color': 'rgb(101,101,101)' },
        },
        {
          id: 'place_village',
          type: 'symbol',
          source: 'openmaptiles',
          paint: { 'text-color': 'rgb(101,101,101)' },
        },
      ])
    )

    expect(getLayer(style, 'place_city')).toMatchObject({
      paint: {
        'text-color': '#4ade80',
        'text-halo-color': '#000000',
        'text-halo-width': 1.5,
      },
    })
    expect(getLayer(style, 'place_village')).toMatchObject({
      paint: { 'text-color': '#2f8f55', 'text-halo-width': 1.2 },
    })
  })

  it('uses the first matching theme for a layer', (): void => {
    const style = themeMapStyle(
      makeStyle([
        {
          id: 'aeroway-area',
          type: 'fill',
          source: 'openmaptiles',
          paint: { 'fill-color': '#000' },
        },
        {
          id: 'aeroway-runway',
          type: 'line',
          source: 'openmaptiles',
          paint: { 'line-color': '#000' },
        },
      ])
    )

    expect(getLayer(style, 'aeroway-area')).toMatchObject({
      paint: { 'fill-color': '#030603' },
    })
    expect(getLayer(style, 'aeroway-runway')).toMatchObject({
      paint: { 'line-color': '#0e2a18' },
    })
  })

  it('leaves layers it has no theme for untouched', (): void => {
    const unknown: LayerSpecification = {
      id: 'some_new_layer',
      type: 'line',
      source: 'openmaptiles',
      paint: { 'line-color': '#123456' },
    }

    expect(getLayer(themeMapStyle(makeStyle([unknown])), unknown.id)).toBe(
      unknown
    )
  })
})

describe('isStyleSpecification', () => {
  it('accepts a style with a version, sources and typed layers', (): void => {
    expect(
      isStyleSpecification({
        version: 8,
        sources: {},
        layers: [{ id: 'background', type: 'background' }],
      })
    ).toBe(true)
  })

  it.each([
    ['null', null],
    ['a string', 'style'],
    ['the wrong version', { version: 7, sources: {}, layers: [] }],
    ['missing sources', { version: 8, layers: [] }],
    ['layers that are not an array', { version: 8, sources: {}, layers: {} }],
    ['a layer with no id', { version: 8, sources: {}, layers: [{ type: 'fill' }] }],
  ])('rejects %s', (_label, value): void => {
    expect(isStyleSpecification(value)).toBe(false)
  })
})

describe('loadThemedMapStyle', () => {
  const STYLE_URL = 'https://tiles.example.com/styles/dark'
  const fetchMock = vi.fn<typeof fetch>()

  const loadFresh = async (): Promise<typeof import('./mapTheme')> => {
    // The module caches the style, so each test needs its own copy
    vi.resetModules()
    return import('./mapTheme')
  }

  beforeEach((): void => {
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach((): void => {
    fetchMock.mockReset()
    vi.unstubAllGlobals()
  })

  it('fetches the style once and themes it', async (): Promise<void> => {
    fetchMock.mockResolvedValue(
      Response.json(
        makeStyle([
          {
            id: 'background',
            type: 'background',
            paint: { 'background-color': '#111' },
          },
        ])
      )
    )
    const { loadThemedMapStyle } = await loadFresh()

    const first = await loadThemedMapStyle(STYLE_URL)
    const second = await loadThemedMapStyle(STYLE_URL)

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(second).toBe(first)
    expect(first?.layers[0]).toMatchObject({
      paint: { 'background-color': '#000000' },
    })
  })

  it('resolves to null on a failed response and retries next time', async (): Promise<void> => {
    fetchMock.mockResolvedValue(new Response(null, { status: 503 }))
    const { loadThemedMapStyle } = await loadFresh()

    expect(await loadThemedMapStyle(STYLE_URL)).toBeNull()
    expect(await loadThemedMapStyle(STYLE_URL)).toBeNull()
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('resolves to null when the request throws or the JSON is not a style', async (): Promise<void> => {
    fetchMock
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(Response.json({ hello: 'world' }))
    const { loadThemedMapStyle } = await loadFresh()

    expect(await loadThemedMapStyle(STYLE_URL)).toBeNull()
    expect(await loadThemedMapStyle(STYLE_URL)).toBeNull()
  })
})
