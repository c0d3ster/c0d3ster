'use client'

import { useEffect, useState } from 'react'

import type { GeoPoint } from './useGeolocation'

const WATCH_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  maximumAge: 10_000,
}

// Skip the watch when the user already said no; without the Permissions API,
// try anyway and let the browser decide
export const canUseLocation = async (): Promise<boolean> => {
  if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
    return false
  }
  if (!navigator.permissions?.query) return true
  const status = await navigator.permissions
    .query({ name: 'geolocation' })
    .catch(() => null)
  return status?.state !== 'denied'
}

// Live position for as long as the component is mounted, or null until the
// first fix (or if location is off)
export const useWatchPosition = (): GeoPoint | null => {
  const [position, setPosition] = useState<GeoPoint | null>(null)

  useEffect(() => {
    let watchId: number | null = null
    let cancelled = false
    void canUseLocation().then((allowed) => {
      if (!allowed || cancelled) return
      watchId = navigator.geolocation.watchPosition(
        ({ coords }) =>
          setPosition({ latitude: coords.latitude, longitude: coords.longitude }),
        // A lost fix keeps the last known position on screen
        () => {},
        WATCH_OPTIONS
      )
    })
    return (): void => {
      cancelled = true
      if (watchId !== null) navigator.geolocation.clearWatch(watchId)
    }
  }, [])

  return position
}
