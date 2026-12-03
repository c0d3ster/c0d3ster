import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useGeolocation } from './useGeolocation'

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

const makeError = (code: number): GeolocationPositionError => ({
  code,
  message: 'nope',
  PERMISSION_DENIED: 1,
  POSITION_UNAVAILABLE: 2,
  TIMEOUT: 3,
})

describe('useGeolocation', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('does not ask for the position until locate runs', () => {
    const spy = vi.spyOn(navigator.geolocation, 'getCurrentPosition')
    const { result } = renderHook(() => useGeolocation())

    expect(result.current.status).toBe('idle')
    expect(spy).not.toHaveBeenCalled()
  })

  it('stores the position once located', () => {
    vi.spyOn(navigator.geolocation, 'getCurrentPosition').mockImplementation(
      (success) => success(makePosition(36.85, -75.98))
    )
    const { result } = renderHook(() => useGeolocation())

    act(() => result.current.locate())

    expect(result.current.status).toBe('located')
    expect(result.current.position).toEqual({ latitude: 36.85, longitude: -75.98 })
  })

  it('reports a denied permission', () => {
    vi.spyOn(navigator.geolocation, 'getCurrentPosition').mockImplementation(
      (_success, failure) => failure?.(makeError(1))
    )
    const { result } = renderHook(() => useGeolocation())

    act(() => result.current.locate())

    expect(result.current.status).toBe('denied')
    expect(result.current.position).toBeNull()
  })

  it('reports other failures as unavailable', () => {
    vi.spyOn(navigator.geolocation, 'getCurrentPosition').mockImplementation(
      (_success, failure) => failure?.(makeError(3))
    )
    const { result } = renderHook(() => useGeolocation())

    act(() => result.current.locate())

    expect(result.current.status).toBe('unavailable')
  })
})
