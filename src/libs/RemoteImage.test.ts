// @vitest-environment node
import type { LookupAddress } from 'node:dns'

import { Buffer } from 'node:buffer'
import { lookup } from 'node:dns'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  detectImageType,
  fetchRemoteImage,
  isBlockedAddress,
  RemoteImageError,
  safeLookup,
  toFileName,
} from './RemoteImage'

vi.mock('node:dns', () => ({ lookup: vi.fn() }))

const resolveTo = (addresses: LookupAddress[]): void => {
  vi.mocked(lookup).mockImplementation(((
    _host: string,
    _options: unknown,
    callback: (error: null, addresses: LookupAddress[]) => void
  ) => callback(null, addresses)) as never)
}

const runLookup = (
  hostname: string,
  all = false
): Promise<{ error: Error | null; address: unknown }> =>
  new Promise((resolve) => {
    safeLookup(hostname, { all }, (error, address) =>
      resolve({ error, address }))
  })

describe('isBlockedAddress', () => {
  it.each([
    '127.0.0.1',
    '10.1.2.3',
    '172.16.0.9',
    '192.168.1.1',
    '169.254.169.254',
    '100.64.0.1',
    '0.0.0.0',
    '::1',
    'fe80::1',
    'fd00::1',
    '::ffff:127.0.0.1',
    'not-an-ip',
  ])('blocks %s', (address) => {
    expect(isBlockedAddress(address)).toBe(true)
  })

  it.each(['93.184.216.34', '8.8.8.8', '2606:4700::1111'])(
    'allows %s',
    (address) => {
      expect(isBlockedAddress(address)).toBe(false)
    }
  )
})

describe('safeLookup', () => {
  beforeEach(() => {
    vi.mocked(lookup).mockReset()
  })

  it('refuses a host that resolves to a private address', async () => {
    resolveTo([{ address: '10.0.0.5', family: 4 }])

    const { error } = await runLookup('internal.example.com')

    expect(error).toBeInstanceOf(RemoteImageError)
  })

  it('refuses a host when any of its addresses is private', async () => {
    resolveTo([
      { address: '93.184.216.34', family: 4 },
      { address: '127.0.0.1', family: 4 },
    ])

    const { error } = await runLookup('mixed.example.com', true)

    expect(error).toBeInstanceOf(RemoteImageError)
  })

  it('passes a public address through in the shape asked for', async () => {
    resolveTo([{ address: '93.184.216.34', family: 4 }])

    await expect(runLookup('example.com')).resolves.toEqual({
      error: null,
      address: '93.184.216.34',
    })
    await expect(runLookup('example.com', true)).resolves.toEqual({
      error: null,
      address: [{ address: '93.184.216.34', family: 4 }],
    })
  })
})

describe('fetchRemoteImage', () => {
  it.each([
    'http://127.0.0.1/logo.png',
    'http://[::1]/logo.png',
    'http://169.254.169.254/latest/meta-data',
  ])('refuses the private address %s without a request', async (url) => {
    await expect(fetchRemoteImage(url)).rejects.toThrow('not allowed')
    expect(lookup).not.toHaveBeenCalled()
  })

  it.each(['file:///etc/passwd', 'ftp://example.com/a.png'])(
    'refuses the non-http URL %s',
    async (url) => {
      await expect(fetchRemoteImage(url)).rejects.toThrow('http and https')
    }
  )

  it('refuses a URL with credentials', async () => {
    await expect(
      fetchRemoteImage('https://user:pass@example.com/a.png')
    ).rejects.toThrow('credentials')
  })
})

describe('detectImageType', () => {
  it('reads the type from the bytes', async () => {
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64'
    )

    await expect(detectImageType(png)).resolves.toEqual({
      contentType: 'image/png',
      extension: 'png',
    })
  })

  it('rejects an SVG', async () => {
    const svg = Buffer.from(
      '<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"></svg>'
    )

    await expect(detectImageType(svg)).rejects.toBeInstanceOf(RemoteImageError)
  })

  it('rejects an HTML page', async () => {
    await expect(
      detectImageType(Buffer.from('<!doctype html><html><body></body></html>'))
    ).rejects.toBeInstanceOf(RemoteImageError)
  })
})

describe('toFileName', () => {
  it('keeps a stray percent sign instead of throwing', () => {
    expect(toFileName(new URL('https://x.test/a/50%off.png'), 'png')).toBe(
      '50_off.png'
    )
  })

  it('decodes encoded segments', () => {
    expect(toFileName(new URL('https://x.test/my%20pic.jpg'), 'jpg')).toBe(
      'my_pic.jpg'
    )
  })
})
