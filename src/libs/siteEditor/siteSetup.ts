import type { Node } from '@babel/types'

import type { SiteSetup } from '@/models'

import {
  descendants,
  parseSource,
  propertyName,
  staticString,
} from './sourceAst'

const ROOT_LAYOUT = 'src/app/layout.tsx'
const NEXT_CONFIGS = ['next.config.ts', 'next.config.mjs', 'next.config.js']
const AI_WORKFLOW = '.github/workflows/site-change.yml'
const BRIDGE_SCRIPT = 'site-bridge.js'

/** Files whose content `readSiteSetup` needs, on top of the indexed ones. */
export const SETUP_FILES = [ROOT_LAYOUT, ...NEXT_CONFIGS]

const nodesOf = (path: string, content: string | undefined): Node[] => {
  const root = content === undefined ? null : parseSource(path, content)
  return root ? descendants(root) : []
}

// The loader may build the address (`${origin}/site-bridge.js`) or sit in an inline script
const mentionsBridge = (node: Node): boolean => {
  if (node.type === 'StringLiteral') return node.value.includes(BRIDGE_SCRIPT)
  return (
    node.type === 'TemplateElement' && node.value.raw.includes(BRIDGE_SCRIPT)
  )
}

// Next's wildcards: `*` is one part of the hostname, `**` any number of them
const hostMatches = (pattern: string, host: string): boolean => {
  const source = pattern
    .split(/(\*+)/)
    .map((part) => {
      if (part === '*') return '[^.]+'
      if (part.startsWith('*')) return '.+'
      return part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')
    })
    .join('')
  return new RegExp(`^${source}$`, 'i').test(host)
}

const parseUrl = (url: string): URL | undefined => {
  try {
    return new URL(url)
  } catch {
    return undefined
  }
}

// One `remotePatterns` entry, written as an object or as `new URL('https://host/**')`. The path is
// ignored on purpose: an entry limited to some paths still means the host was set up.
const allowsHost = (node: Node, host: string): boolean => {
  if (node.type === 'NewExpression') {
    const [address] = node.arguments
    const isUrl =
      node.callee.type === 'Identifier' && node.callee.name === 'URL'
    const url = isUrl && address ? parseUrl(staticString(address) ?? '') : null
    return url?.protocol === 'https:' && hostMatches(url.hostname, host)
  }
  if (node.type !== 'ObjectExpression') return false

  const field = (name: string): string | undefined => {
    const property = node.properties.find((item) => propertyName(item) === name)
    return property?.type === 'ObjectProperty'
      ? staticString(property.value)
      : undefined
  }
  const hostname = field('hostname')
  const isHttps = /^https:?$/.test(field('protocol') ?? 'https')
  return (
    isHttps &&
    !field('port') &&
    hostname !== undefined &&
    hostMatches(hostname, host)
  )
}

type SiteSetupInput = {
  // Every path in the repo
  paths: string[]
  // File contents by path
  contents: ReadonlyMap<string, string>
  // Host of R2_MEDIA_URL, such as media.example.com
  mediaHost?: string
}

/** What the client repo already has in place for the editor. Commented-out code doesn't count. */
export const readSiteSetup = ({
  paths,
  contents,
  mediaHost,
}: SiteSetupInput): SiteSetup => {
  const imageEntries = NEXT_CONFIGS.flatMap((path) =>
    nodesOf(path, contents.get(path))
  )
    .filter((node) => propertyName(node) === 'remotePatterns')
    .flatMap(descendants)

  return {
    bridgeInstalled: nodesOf(ROOT_LAYOUT, contents.get(ROOT_LAYOUT)).some(
      mentionsBridge
    ),
    imageHostAllowed:
      mediaHost !== undefined &&
      imageEntries.some((node) => allowsHost(node, mediaHost)),
    aiWorkflowPresent: paths.includes(AI_WORKFLOW),
  }
}
