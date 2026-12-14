'use client'

import type {
  ExpressionSpecification,
  GeoJSONSource,
  GeolocateControl as GeolocateControlInstance,
  StyleSpecification,
} from 'maplibre-gl'
import type {
  LayerProps,
  MapLayerMouseEvent,
  MapRef,
} from 'react-map-gl/maplibre'

import 'maplibre-gl/dist/maplibre-gl.css'
import { setWorkerUrl } from 'maplibre-gl'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  GeolocateControl,
  Layer,
  Map as MapGL,
  Marker,
  NavigationControl,
  Source,
} from 'react-map-gl/maplibre'

import type { GeoPoint } from '@/hooks'

import { MAP_STYLE_URL } from '@/constants'
import { canUseLocation } from '@/hooks'

import type { Lead } from './leadMapUtils'

import {
  createDiamondImage,
  getLeadBounds,
  toLeadFeatureCollection,
} from './leadMapUtils'
import { loadThemedMapStyle } from './mapTheme'

// maplibre-gl finds its worker next to itself via import.meta.url, but webpack
// bakes that in as a file:// path, so the worker URL comes out empty and the
// map never loads. Point it at the copy webpack emits as an asset instead.
setWorkerUrl(
  new URL('maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url).href
)

const SOURCE_ID = 'leads'
const DIAMOND_IMAGE = 'lead-diamond'
const DIAMOND_SIZE = 32
const DIAMOND_PIXEL_RATIO = 2
// Half the diamond's diagonal in CSS pixels at icon-size 1
const DIAMOND_HALF_WIDTH = (DIAMOND_SIZE * 0.375) / DIAMOND_PIXEL_RATIO

// Start on the continental US, then fly in once the leads fit or the user is
// located. Bounds rather than a fixed zoom so it frames the US on any screen
const INITIAL_VIEW = {
  bounds: [
    [-125, 24],
    [-66.5, 49.5],
  ] satisfies [[number, number], [number, number]],
}

const NOT_CLUSTER: ExpressionSpecification = ['!', ['has', 'point_count']]

const clusterLayer: LayerProps = {
  id: 'lead-clusters',
  type: 'circle',
  source: SOURCE_ID,
  filter: ['has', 'point_count'],
  paint: {
    'circle-color': '#16a34a',
    'circle-opacity': 0.85,
    'circle-stroke-color': '#ffffff',
    'circle-stroke-width': 2,
    'circle-radius': ['step', ['get', 'point_count'], 16, 10, 20, 50, 26],
  },
}

const clusterCountLayer: LayerProps = {
  id: 'lead-cluster-count',
  type: 'symbol',
  source: SOURCE_ID,
  filter: ['has', 'point_count'],
  layout: {
    'text-field': '{point_count_abbreviated}',
    'text-font': ['Noto Sans Bold'],
    'text-size': 13,
  },
  paint: { 'text-color': '#ffffff' },
}

// Pitch leads (filled, sized by score) and above-threshold dots
const circleLayer: LayerProps = {
  id: 'lead-circles',
  type: 'circle',
  source: SOURCE_ID,
  filter: [
    'all',
    NOT_CLUSTER,
    ['in', ['get', 'markerKind'], ['literal', ['pitch', 'above', 'unscored']]],
  ],
  paint: {
    'circle-color': ['get', 'color'],
    'circle-radius': ['get', 'radius'],
    'circle-opacity': ['case', ['==', ['get', 'markerKind'], 'above'], 0.5, 1],
    'circle-stroke-color': '#ffffff',
    'circle-stroke-width': 1,
  },
}

// Unreachable leads: hollow orange ring
const ringLayer: LayerProps = {
  id: 'lead-rings',
  type: 'circle',
  source: SOURCE_ID,
  filter: ['all', NOT_CLUSTER, ['==', ['get', 'markerKind'], 'unreachable']],
  paint: {
    'circle-color': 'rgba(0, 0, 0, 0)',
    'circle-radius': ['get', 'radius'],
    'circle-stroke-color': ['get', 'color'],
    'circle-stroke-width': 3,
  },
}

// Leads that need a site: a diamond sized by review count, green for greenfield
// and blue for a dead site, parked domain or social page
const diamondLayer: LayerProps = {
  id: 'lead-diamonds',
  type: 'symbol',
  source: SOURCE_ID,
  filter: [
    'all',
    NOT_CLUSTER,
    ['in', ['get', 'markerKind'], ['literal', ['greenfield', 'no_site']]],
  ],
  layout: {
    'icon-image': DIAMOND_IMAGE,
    'icon-size': ['/', ['get', 'radius'], DIAMOND_HALF_WIDTH],
    'icon-allow-overlap': true,
  },
  // The black halo separates the diamonds from the green roads
  paint: {
    'icon-color': ['get', 'color'],
    'icon-halo-color': '#000000',
    'icon-halo-width': 1.5,
  },
}

// Status badge (visited, won, do not contact) at the marker's top right
const badgeLayer: LayerProps = {
  id: 'lead-badges',
  type: 'circle',
  source: SOURCE_ID,
  filter: ['all', NOT_CLUSTER, ['!=', ['get', 'badge'], '']],
  paint: {
    'circle-color': ['get', 'badge'],
    'circle-radius': 4,
    'circle-stroke-color': '#ffffff',
    'circle-stroke-width': 1.5,
    'circle-translate': [8, -8],
  },
}

const INTERACTIVE_LAYERS = [
  'lead-clusters',
  'lead-circles',
  'lead-rings',
  'lead-diamonds',
]

type LeadMapProps = {
  leads: readonly Lead[]
  threshold: number
  onSelect: (leadId: string) => void
  // Shown as the blue dot whether or not the camera is following
  userLocation: GeoPoint | null
  followOnLoad: boolean
  onFollowStarted: () => void
}

export const LeadMap = ({
  leads,
  threshold,
  onSelect,
  userLocation,
  followOnLoad,
  onFollowStarted,
}: LeadMapProps): React.ReactElement => {
  const mapRef = useRef<MapRef>(null)
  const hasFitted = useRef(false)
  const geolocateRef = useRef<GeolocateControlInstance>(null)
  const [isLoaded, setIsLoaded] = useState(false)
  const [cursor, setCursor] = useState('')
  // Null until the themed style is ready, so the stock style never flashes
  const [mapStyle, setMapStyle] = useState<StyleSpecification | string | null>(
    null
  )

  useEffect(() => {
    let isCurrent = true
    void loadThemedMapStyle(MAP_STYLE_URL).then((style) => {
      // Fall back to the stock dark style if the theme can't load
      if (isCurrent) setMapStyle(style ?? MAP_STYLE_URL)
    })
    return (): void => {
      isCurrent = false
    }
  }, [])

  const data = useMemo(
    () => toLeadFeatureCollection(leads, threshold),
    [leads, threshold]
  )
  const bounds = useMemo(() => getLeadBounds(leads), [leads])

  // Fit once per mount (LeadsView remounts per run) so filter changes and
  // refetches don't discard the user's pan/zoom
  useEffect(() => {
    if (!isLoaded || !bounds || hasFitted.current) return
    hasFitted.current = true
    mapRef.current?.fitBounds(bounds, { padding: 48, maxZoom: 15 })
  }, [isLoaded, bounds])

  // The first map of a visit follows the user. Panning away stops the camera;
  // the locate button follows again. A map built for a run switch only fits
  // the run, so the camera stays where the user asked to look
  useEffect(() => {
    if (!isLoaded || !followOnLoad) return
    let cancelled = false
    void canUseLocation().then((allowed) => {
      if (!allowed || cancelled) return
      geolocateRef.current?.trigger()
      onFollowStarted()
    })
    return () => {
      cancelled = true
    }
  }, [isLoaded, followOnLoad, onFollowStarted])

  const handleLoad = useCallback((): void => {
    const map = mapRef.current
    if (map && !map.hasImage(DIAMOND_IMAGE)) {
      map.addImage(DIAMOND_IMAGE, createDiamondImage(DIAMOND_SIZE), {
        sdf: true,
        pixelRatio: DIAMOND_PIXEL_RATIO,
      })
    }
    setIsLoaded(true)
  }, [])

  const handleClick = useCallback(
    async (event: MapLayerMouseEvent): Promise<void> => {
      const feature = event.features?.[0]
      if (!feature) return

      const clusterId: unknown = feature.properties.cluster_id
      if (typeof clusterId === 'number') {
        const source = mapRef.current?.getSource<GeoJSONSource>(SOURCE_ID)
        if (!source || feature.geometry.type !== 'Point') return
        // A stale cluster id rejects once the data has changed
        const zoom = await source
          .getClusterExpansionZoom(clusterId)
          .catch(() => null)
        if (zoom === null) return
        const [longitude = 0, latitude = 0] = feature.geometry.coordinates
        mapRef.current?.easeTo({ center: [longitude, latitude], zoom })
        return
      }

      const leadId: unknown = feature.properties.id
      if (typeof leadId === 'string') onSelect(leadId)
    },
    [onSelect]
  )

  if (!mapStyle) {
    return (
      <div className='h-[60vh] min-h-80 w-full animate-pulse rounded-lg border border-green-400/20 bg-green-400/5' />
    )
  }

  return (
    <div className='lead-map h-[60vh] min-h-80 w-full overflow-hidden rounded-lg border border-green-400/20 bg-black'>
      <MapGL
        ref={mapRef}
        initialViewState={INITIAL_VIEW}
        mapStyle={mapStyle}
        interactiveLayerIds={INTERACTIVE_LAYERS}
        cursor={cursor}
        onLoad={handleLoad}
        onClick={(event) => void handleClick(event)}
        onMouseEnter={() => setCursor('pointer')}
        onMouseLeave={() => setCursor('')}
      >
        <NavigationControl position='top-right' showCompass={false} />
        {/* Camera follow and re-center only; the dot below is always drawn */}
        <GeolocateControl
          ref={geolocateRef}
          position='top-right'
          trackUserLocation
          showUserLocation={false}
          showAccuracyCircle={false}
          positionOptions={{ enableHighAccuracy: true }}
          fitBoundsOptions={{ maxZoom: 15 }}
        />
        {userLocation && (
          <Marker
            longitude={userLocation.longitude}
            latitude={userLocation.latitude}
            anchor='center'
          >
            <span
              role='img'
              aria-label='Your location'
              className='pointer-events-none block size-4 rounded-full border-2 border-white bg-blue-500 shadow-[0_0_0_6px_rgba(59,130,246,0.25)]'
            />
          </Marker>
        )}
        <Source
          id={SOURCE_ID}
          type='geojson'
          data={data}
          cluster
          clusterMaxZoom={14}
          clusterRadius={50}
        >
          <Layer {...clusterLayer} />
          <Layer {...clusterCountLayer} />
          <Layer {...circleLayer} />
          <Layer {...ringLayer} />
          <Layer {...diamondLayer} />
          <Layer {...badgeLayer} />
        </Source>
      </MapGL>
    </div>
  )
}
