import type { LayerSpecification, StyleSpecification } from 'maplibre-gl'

// The site's black and green, tuned dim enough that lead markers stay on top
const PALETTE = {
  black: '#000000',
  land: '#030603',
  water: '#04150d',
  park: '#05140a',
  building: '#07110a',
  buildingOutline: '#0d2416',
  minorRoad: '#0e2a18',
  majorRoad: '#0f4425',
  motorway: '#17613a',
  rail: '#0b2214',
  boundary: '#14532d',
  label: '#4ade80', // green-400
  labelDim: '#2f8f55',
  roadLabel: '#3a9a60',
}

type LayerTheme = {
  color: string
  outline?: string
  opacity?: number
  haloWidth?: number
}

// First match wins, so specific patterns sit above general ones. Ids are
// from OpenFreeMap's dark style; a layer no pattern matches keeps its color.
const LAYER_THEMES: [RegExp, LayerTheme][] = [
  [/^background$/, { color: PALETTE.black }],
  [/^(water|waterway)$/, { color: PALETTE.water }],
  [/^(landcover_(wood|ice_shelf|glacier)|landuse_park)$/, { color: PALETTE.park }],
  [/^landuse_residential$/, { color: PALETTE.land, opacity: 0.6 }],
  [/^building$/, { color: PALETTE.building, outline: PALETTE.buildingOutline }],
  [/^aeroway-area$/, { color: PALETTE.land }],
  [/^aeroway/, { color: PALETTE.minorRoad }],
  [/^road_(area_)?pier$/, { color: PALETTE.land }],
  [/^highway_(path|minor)$/, { color: PALETTE.minorRoad }],
  [/^highway_(major|motorway)_casing$/, { color: PALETTE.black }],
  [/^highway_major_(inner|subtle)$/, { color: PALETTE.majorRoad }],
  [/^highway_motorway_(inner|subtle)$/, { color: PALETTE.motorway }],
  [/^railway/, { color: PALETTE.rail }],
  [/^boundary/, { color: PALETTE.boundary }],
  [/^highway_name/, { color: PALETTE.roadLabel, haloWidth: 1.2 }],
  [/^water_name$/, { color: PALETTE.labelDim, haloWidth: 1 }],
  [
    /^place_(city|state|country)/,
    { color: PALETTE.label, haloWidth: 1.5 },
  ],
  [/^place_/, { color: PALETTE.labelDim, haloWidth: 1.2 }],
]

export const MAP_THEME_BACKGROUND = PALETTE.black

const getLayerTheme = (id: string): LayerTheme | undefined =>
  LAYER_THEMES.find(([pattern]) => pattern.test(id))?.[1]

const themeLayer = (layer: LayerSpecification): LayerSpecification => {
  const theme = getLayerTheme(layer.id)
  if (!theme) return layer

  const { color, outline, opacity, haloWidth } = theme

  switch (layer.type) {
    case 'background':
      return { ...layer, paint: { ...layer.paint, 'background-color': color } }
    case 'fill':
      return {
        ...layer,
        paint: {
          ...layer.paint,
          'fill-color': color,
          ...(outline && { 'fill-outline-color': outline }),
          ...(opacity !== undefined && { 'fill-opacity': opacity }),
        },
      }
    case 'line':
      return { ...layer, paint: { ...layer.paint, 'line-color': color } }
    case 'symbol':
      return {
        ...layer,
        paint: {
          ...layer.paint,
          'text-color': color,
          'text-halo-color': PALETTE.black,
          ...(haloWidth !== undefined && { 'text-halo-width': haloWidth }),
        },
      }
    default:
      return layer
  }
}

export const themeMapStyle = (
  style: StyleSpecification
): StyleSpecification => ({
  ...style,
  layers: style.layers.map(themeLayer),
})

// The style comes from the tile server as untyped JSON; check the parts the
// map and themeMapStyle rely on before treating it as a style
export const isStyleSpecification = (
  value: unknown
): value is StyleSpecification =>
  typeof value === 'object' &&
  value !== null &&
  'version' in value &&
  value.version === 8 &&
  'sources' in value &&
  typeof value.sources === 'object' &&
  value.sources !== null &&
  'layers' in value &&
  Array.isArray(value.layers) &&
  value.layers.every(
    (layer: unknown) =>
      typeof layer === 'object' &&
      layer !== null &&
      'id' in layer &&
      typeof layer.id === 'string' &&
      'type' in layer &&
      typeof layer.type === 'string'
  )

let themedStylePromise: Promise<StyleSpecification | null> | null = null

// Fetched once and shared across map remounts. Resolves to null on any
// failure so the map can fall back to the unthemed style URL, and drops the
// cached failure so the next mount tries again.
export const loadThemedMapStyle = (
  url: string
): Promise<StyleSpecification | null> => {
  themedStylePromise ??= fetch(url)
    .then(async (response): Promise<unknown> =>
      response.ok ? response.json() : null
    )
    .then((json) => (isStyleSpecification(json) ? themeMapStyle(json) : null))
    .catch(() => null)
    .then((style) => {
      if (!style) themedStylePromise = null
      return style
    })
  return themedStylePromise
}
