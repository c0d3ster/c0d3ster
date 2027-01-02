import type { Node } from '@babel/types'

import { matchRemotePattern } from 'next/dist/shared/lib/match-remote-pattern'

import type { SiteSetup } from '@/models'

import {
  descendants,
  parseSource,
  propertyName,
  staticString,
  unwrapTypes,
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

// Next's own matcher, so wildcards mean here what they mean on the client's site
const hostMatches = (
  hostname: string,
  port: string,
  host: string
): boolean =>
  hostname !== '' &&
  matchRemotePattern({ hostname, port }, new URL(`https://${host}`))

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
    return (
      url?.protocol === 'https:' && hostMatches(url.hostname, url.port, host)
    )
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
    hostname !== undefined &&
    hostMatches(hostname, field('port') ?? '', host)
  )
}

// Every node under a `remotePatterns` value, following a name to its top-level const
const remotePatternNodes = (
  path: string,
  content: string | undefined
): Node[] => {
  const root = content === undefined ? null : parseSource(path, content)
  if (!root) return []

  const constants = new Map<string, Node>()
  root.program.body.forEach((statement) => {
    const declaration =
      statement.type === 'ExportNamedDeclaration'
        ? statement.declaration
        : statement
    if (declaration?.type !== 'VariableDeclaration') return
    if (declaration.kind !== 'const') return
    declaration.declarations.forEach(({ id, init }) => {
      if (id.type === 'Identifier' && init) constants.set(id.name, init)
    })
  })

  return descendants(root).flatMap((node) => {
    if (node.type !== 'ObjectProperty') return []
    if (propertyName(node) !== 'remotePatterns') return []
    const value = unwrapTypes(node.value)
    const resolved =
      value.type === 'Identifier' ? constants.get(value.name) : value
    return resolved ? descendants(resolved) : []
  })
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
    remotePatternNodes(path, contents.get(path))
  )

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
