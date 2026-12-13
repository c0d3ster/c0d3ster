import type { LookupAddress, LookupOptions } from 'node:dns'
import type { IncomingMessage } from 'node:http'

import { fileTypeFromBuffer } from 'file-type'
import { Buffer } from 'node:buffer'
import { lookup as dnsLookup } from 'node:dns'
import http from 'node:http'
import https from 'node:https'
import { BlockList, isIP } from 'node:net'

// Server-only: downloads an image from a URL a third party controls (a lead's own site).

const MAX_BYTES = 5 * 1024 * 1024
const TIMEOUT_MS = 10_000
const MAX_REDIRECTS = 3

const RASTER_TYPES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
}

export class RemoteImageError extends Error {}

type RemoteImage = {
  buffer: Buffer
  contentType: string
  fileName: string
}

// Loopback, private, link-local, CGNAT, multicast and other non-public ranges
const blockList = new BlockList()
for (const [network, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
] as const) {
  blockList.addSubnet(network, prefix, 'ipv4')
}
for (const [network, prefix] of [
  ['::', 128],
  ['::1', 128],
  ['64:ff9b::', 96],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8],
] as const) {
  blockList.addSubnet(network, prefix, 'ipv6')
}

const IPV4_MAPPED = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i

export const isBlockedAddress = (address: string): boolean => {
  const mapped = IPV4_MAPPED.exec(address)?.[1]
  if (mapped) return isBlockedAddress(mapped)
  const family = isIP(address)
  if (family === 4) return blockList.check(address, 'ipv4')
  if (family === 6) return blockList.check(address, 'ipv6')
  // Not an IP at all: refuse rather than guess
  return true
}

/**
 * DNS lookup for the HTTP agent that refuses non-public addresses. Checking here, at
 * connect time, means a host can't pass a check and then resolve somewhere else.
 */
export const safeLookup = (
  hostname: string,
  options: LookupOptions,
  callback: (
    error: NodeJS.ErrnoException | null,
    address: string | LookupAddress[],
    family?: number
  ) => void
): void => {
  dnsLookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) {
      callback(error, '')
      return
    }
    const [first] = addresses
    if (!first || addresses.some(({ address }) => isBlockedAddress(address))) {
      callback(new RemoteImageError(`${hostname} resolves to a blocked address`), '')
      return
    }
    if (options.all) {
      callback(null, addresses)
      return
    }
    callback(null, first.address, first.family)
  })
}

const assertFetchableUrl = (url: URL): void => {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new RemoteImageError('Only http and https URLs can be downloaded')
  }
  if (url.username || url.password) {
    throw new RemoteImageError('URLs with credentials are not allowed')
  }
  // An IP literal skips the lookup, so it is checked here
  const host = url.hostname.replace(/^\[|\]$/g, '')
  if (isIP(host) && isBlockedAddress(host)) {
    throw new RemoteImageError('That address is not allowed')
  }
}

type FetchResult =
  | { kind: 'redirect'; location: URL }
  | { kind: 'body'; buffer: Buffer }

const readBody = (response: IncomingMessage): Promise<Buffer> =>
  new Promise((resolve, reject) => {
    const declared = Number(response.headers['content-length'])
    if (declared > MAX_BYTES) {
      response.destroy()
      reject(new RemoteImageError('Image is larger than 5MB'))
      return
    }
    const chunks: Buffer[] = []
    let total = 0
    response.on('data', (chunk: Buffer) => {
      total += chunk.length
      if (total > MAX_BYTES) {
        response.destroy()
        reject(new RemoteImageError('Image is larger than 5MB'))
        return
      }
      chunks.push(chunk)
    })
    response.on('end', () => resolve(Buffer.concat(chunks)))
    response.on('error', reject)
  })

const fetchOnce = (url: URL, signal: AbortSignal): Promise<FetchResult> =>
  new Promise((resolve, reject) => {
    assertFetchableUrl(url)
    const client = url.protocol === 'https:' ? https : http
    const request = client.get(
      url,
      {
        lookup: safeLookup,
        signal,
        headers: { 'accept': 'image/*', 'user-agent': 'c0d3ster' },
      },
      (response) => {
        const status = response.statusCode ?? 0
        const { location } = response.headers
        if (status >= 300 && status < 400 && location) {
          response.resume()
          resolve({ kind: 'redirect', location: new URL(location, url) })
          return
        }
        if (status < 200 || status >= 300) {
          response.resume()
          reject(new RemoteImageError(`Download failed with status ${status}`))
          return
        }
        readBody(response).then(
          (buffer) => resolve({ kind: 'body', buffer }),
          reject
        )
      }
    )
    request.on('error', reject)
  })

const looksLikeSvg = (buffer: Buffer): boolean => {
  const head = buffer.subarray(0, 2048).toString('utf8')
  return /<svg[\s>]/i.test(head) && !/<html[\s>]/i.test(head)
}

/**
 * The type from the bytes, not the server's header. PNG, JPEG, WebP, GIF or SVG.
 */
export const detectImageType = async (
  buffer: Buffer
): Promise<{ contentType: string; extension: string }> => {
  const sniffed = await fileTypeFromBuffer(buffer)
  const extension = sniffed && RASTER_TYPES[sniffed.mime]
  if (sniffed && extension) return { contentType: sniffed.mime, extension }
  // file-type reports an SVG with an XML prolog as application/xml
  const textual = !sniffed || sniffed.mime === 'application/xml'
  if (textual && looksLikeSvg(buffer)) {
    return { contentType: 'image/svg+xml', extension: 'svg' }
  }
  throw new RemoteImageError('Not a PNG, JPEG, WebP, GIF or SVG image')
}

const toFileName = (url: URL, extension: string): string => {
  const last = decodeURIComponent(url.pathname.split('/').pop() ?? '')
  const base = last.replace(/\.[^.]*$/, '').replace(/[^a-z0-9-]/gi, '_').slice(0, 80)
  return `${base || 'image'}.${extension}`
}

/**
 * Download an image with SSRF guardrails: http(s) only, public addresses only (checked after
 * DNS resolution, on every redirect), 10s overall, 5MB cap, and an image type check.
 */
export const fetchRemoteImage = async (rawUrl: string): Promise<RemoteImage> => {
  let url: URL
  try {
    url = new URL(rawUrl)
  } catch {
    throw new RemoteImageError('Invalid URL')
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects += 1) {
      const result = await fetchOnce(url, controller.signal)
      if (result.kind === 'redirect') {
        url = result.location
        continue
      }
      const { contentType, extension } = await detectImageType(result.buffer)
      return {
        buffer: result.buffer,
        contentType,
        fileName: toFileName(url, extension),
      }
    }
    throw new RemoteImageError('Too many redirects')
  } catch (error) {
    if (controller.signal.aborted) {
      throw new RemoteImageError('Download timed out after 10s')
    }
    throw error
  } finally {
    clearTimeout(timer)
  }
}
