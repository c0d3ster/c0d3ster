'use client'

import { useCallback, useState } from 'react'

export type GeoPoint = {
  latitude: number
  longitude: number
}

type GeolocationStatus = 'idle' | 'locating' | 'located' | 'denied' | 'unavailable'

type GeolocationState = {
  position: GeoPoint | null
  status: GeolocationStatus
}

type UseGeolocationResult = GeolocationState & {
  locate: () => void
}

const POSITION_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  timeout: 15_000,
  maximumAge: 60_000,
}

// Asks for the position only when locate() runs, never on mount
export const useGeolocation = (): UseGeolocationResult => {
  const [state, setState] = useState<GeolocationState>({
    position: null,
    status: 'idle',
  })

  const locate = useCallback((): void => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setState({ position: null, status: 'unavailable' })
      return
    }

    setState((previous) => ({ ...previous, status: 'locating' }))
    navigator.geolocation.getCurrentPosition(
      ({ coords }) =>
        setState({
          position: { latitude: coords.latitude, longitude: coords.longitude },
          status: 'located',
        }),
      (error) =>
        setState({
          position: null,
          status:
            error.code === error.PERMISSION_DENIED ? 'denied' : 'unavailable',
        }),
      POSITION_OPTIONS
    )
  }, [])

  return { ...state, locate }
}
