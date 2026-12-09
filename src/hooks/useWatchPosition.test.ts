import { renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useWatchPosition } from './useWatchPosition'

const makePosition = (latitude: number, longitude: number): GeolocationPosition => {
  const coords: GeolocationCoordinates = {
    latitude,
    longitude,
    accuracy: 10,
    altitude: null,
    altitudeAccuracy: null,
    heading: null,
    speed: null,
    toJSON: () => ({ latitude, longitude }),
  }
  return { coords, timestamp: Date.now(), toJSON: () => ({ coords }) }
}

const stubPermission = (state: PermissionState): void => {
  vi.spyOn(navigator.permissions, 'query').mockResolvedValue({ state } as PermissionStatus)
}

describe('useWatchPosition', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('follows position updates and stops watching on unmount', async () => {
    stubPermission('granted')
    let report: PositionCallback = () => {}
    vi.spyOn(navigator.geolocation, 'watchPosition').mockImplementation((success) => {
      report = success
      return 7
    })
    const clearWatch = vi.spyOn(navigator.geolocation, 'clearWatch').mockImplementation(() => {})
    const { result, unmount } = renderHook(() => useWatchPosition())

    await waitFor(() => expect(navigator.geolocation.watchPosition).toHaveBeenCalled())
    report(makePosition(36.85, -75.98))
    await waitFor(() => expect(result.current).toEqual({ latitude: 36.85, longitude: -75.98 }))
    report(makePosition(36.86, -75.99))
    await waitFor(() => expect(result.current).toEqual({ latitude: 36.86, longitude: -75.99 }))

    unmount()

    expect(clearWatch).toHaveBeenCalledWith(7)
  })

  it('does not watch when location was denied', async () => {
    stubPermission('denied')
    const watch = vi.spyOn(navigator.geolocation, 'watchPosition')
    const { result } = renderHook(() => useWatchPosition())

    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(watch).not.toHaveBeenCalled()
    expect(result.current).toBeNull()
  })
})
