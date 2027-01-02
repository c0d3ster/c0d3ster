import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import type { SiteSetup } from '@/models'

import {
  indexSite,
  MAX_FILE_BYTES,
  MAX_FILES,
  MAX_SLOTS,
  selectSourcePaths,
} from './index'

const LAYOUT = 'src/app/layout.tsx'
const CONFIG = 'next.config.ts'
const WORKFLOW = '.github/workflows/site-change.yml'

const fixture = (name: string): string =>
  readFileSync(`tests/fixtures/site-editor/${name}.txt`, 'utf8')

const index = (
  files: Record<string, string>,
  mediaHost: string | undefined = 'media.example.com'
): ReturnType<typeof indexSite> =>
  indexSite({
    paths: Object.keys(files),
    contents: new Map(Object.entries(files)),
    mediaHost,
  })

const noGaps = {
  skippedFiles: [],
  oversizedFiles: [],
  unparsedFiles: [],
  missingFiles: [],
  droppedSlots: 0,
}

describe('selectSourcePaths', () => {
  it('takes pages, data and components, pages first', () => {
    const { indexed, skipped } = selectSourcePaths([
      'src/components/Hero.tsx',
      LAYOUT,
      'src/data/team.ts',
      'src/data/menu.tsx',
      'src/app/(public)/about/page.tsx',
      'src/app/page.tsx',
    ])

    expect(indexed).toEqual([
      'src/app/(public)/about/page.tsx',
      'src/app/page.tsx',
      'src/data/menu.tsx',
      'src/data/team.ts',
      LAYOUT,
      'src/components/Hero.tsx',
    ])
    expect(skipped).toEqual([])
  })

  it('skips tests, api, auth and everything out of scope', () => {
    const { indexed } = selectSourcePaths([
      'src/app/page.test.tsx',
      'src/components/__tests__/Hero.tsx',
      'src/components/Hero.spec.tsx',
      'src/app/api/og/image.tsx',
      'src/app/(auth)/profile/page.tsx',
      'src/app/robots.ts',
      'src/components/index.ts',
      'src/data/types.d.ts',
      'src/libs/copy.tsx',
      CONFIG,
    ])

    expect(indexed).toEqual([])
  })

  it('reads the config the setup flags need without indexing it', () => {
    expect(selectSourcePaths([CONFIG, LAYOUT, WORKFLOW]).toRead).toEqual([
      LAYOUT,
      CONFIG,
    ])
  })
})

describe('indexSite', () => {
  it('indexes a repo with nothing left out', () => {
    const { slots, gaps } = index({
      'src/app/page.tsx': fixture('generated/page.tsx'),
      'src/app/about/page.tsx': fixture('generated/about.tsx'),
      'src/libs/other.ts': "export const a = ['ignored']",
    })

    expect(new Set(slots.map(({ file }) => file))).toEqual(
      new Set(['src/app/page.tsx', 'src/app/about/page.tsx'])
    )
    expect(gaps).toEqual(noGaps)
  })

  it('reports files over the file cap, keeping pages', () => {
    const files = Object.fromEntries(
      Array.from({ length: MAX_FILES + 1 }, (_, i) => [
        `src/components/C${String(i).padStart(3, '0')}.tsx`,
        'export const C = () => <p>Hi</p>',
      ])
    )
    const { slots, gaps } = index({
      ...files,
      'src/app/page.tsx': '<p>Home</p>',
    })

    expect(slots).toHaveLength(MAX_FILES)
    expect(slots[0]?.value).toBe('Home')
    expect(gaps.skippedFiles).toEqual([
      'src/components/C199.tsx',
      'src/components/C200.tsx',
    ])
  })

  it('measures the size cap in bytes', () => {
    const fits = `<p>${'a'.repeat(MAX_FILE_BYTES - 7)}</p>`
    const { slots, gaps } = index({
      'src/app/a/page.tsx': fits,
      'src/app/b/page.tsx': `${fits} `,
      'src/app/c/page.tsx': `<p>${'é'.repeat(MAX_FILE_BYTES / 2)}</p>`,
    })

    expect(slots).toHaveLength(1)
    expect(gaps.oversizedFiles).toEqual([
      'src/app/b/page.tsx',
      'src/app/c/page.tsx',
    ])
  })

  it('reports slots over the slot cap', () => {
    const items = Array.from({ length: MAX_SLOTS + 5 }, (_, i) => `'item ${i}'`)
    const { slots, gaps } = index({
      'src/data/items.ts': `export const items = [${items.join()}]`,
    })

    expect(slots).toHaveLength(MAX_SLOTS)
    expect(gaps.droppedSlots).toBe(5)
  })

  it('reports files that could not be parsed or were not read', () => {
    const { slots, gaps } = indexSite({
      paths: ['src/app/page.tsx', 'src/app/b/page.tsx'],
      contents: new Map([['src/app/page.tsx', 'const = <p>Hi</p>']]),
    })

    expect(slots).toEqual([])
    expect(gaps).toEqual({
      ...noGaps,
      unparsedFiles: ['src/app/page.tsx'],
      missingFiles: ['src/app/b/page.tsx'],
    })
  })
})

describe('setup flags', () => {
  const setupOf = (
    files: Record<string, string>,
    mediaHost?: string
  ): SiteSetup => index(files, mediaHost).setup

  const allowsHost = (remotePatterns: string): boolean =>
    setupOf({
      [CONFIG]: `export default { images: { remotePatterns: [${remotePatterns}] } }`,
    }).imageHostAllowed

  it('are all false for the template as it is today', () => {
    expect(
      setupOf({
        [LAYOUT]: fixture('template/layout.tsx'),
        [CONFIG]: fixture('template/next.config.ts'),
        '.github/workflows/CI.yml': '',
      })
    ).toEqual({
      bridgeInstalled: false,
      imageHostAllowed: false,
      aiWorkflowPresent: false,
    })
  })

  it('are all true for a site with editor support', () => {
    expect(
      setupOf({
        [LAYOUT]: fixture('ready/layout.tsx'),
        [CONFIG]: fixture('ready/next.config.ts'),
        [WORKFLOW]: '',
      })
    ).toEqual({
      bridgeInstalled: true,
      imageHostAllowed: true,
      aiWorkflowPresent: true,
    })
  })

  it('finds the bridge in a script tag, not in a comment or page text', () => {
    const layout = (body: string): boolean =>
      setupOf({ [LAYOUT]: `export const L = () => <html>${body}</html>` })
        .bridgeInstalled

    expect(layout("<Script src='https://c0d3ster.com/site-bridge.js' />")).toBe(
      true
    )
    expect(layout("{/* <Script src='/site-bridge.js' /> */}")).toBe(false)
    expect(layout('<p>site-bridge.js</p>')).toBe(false)
  })

  it('allows a path-limited entry, a URL entry and wildcards', () => {
    expect(
      allowsHost("{ hostname: 'media.example.com', pathname: '/sites/**' }")
    ).toBe(true)
    expect(allowsHost("new URL('https://media.example.com/sites/**')")).toBe(
      true
    )
    expect(allowsHost("{ protocol: 'https', hostname: '*.example.com' }")).toBe(
      true
    )
    expect(allowsHost("{ hostname: '**' }")).toBe(true)
  })

  it('refuses a commented-out entry, another host, and plain http', () => {
    expect(allowsHost("// { hostname: 'media.example.com' }\n")).toBe(false)
    expect(allowsHost("{ hostname: 'mediaXexample.com' }")).toBe(false)
    expect(allowsHost("{ hostname: '*.media.example.com' }")).toBe(false)
    expect(
      allowsHost("{ protocol: 'http', hostname: 'media.example.com' }")
    ).toBe(false)
  })

  it('follows remotePatterns to a top-level const', () => {
    const allowed = (config: string): boolean =>
      setupOf({ [CONFIG]: config }).imageHostAllowed
    const list = "[{ hostname: 'media.example.com' }]"

    expect(
      allowed(
        `const remotePatterns = ${list}; export default { images: { remotePatterns } }`
      )
    ).toBe(true)
    expect(
      allowed(
        `export const hosts: object[] = ${list}; export default { images: { remotePatterns: hosts } }`
      )
    ).toBe(true)
    expect(
      allowed(
        `const hosts = ${list}; export default { images: { remotePatterns: [] } }`
      )
    ).toBe(false)
  })

  it('checks the port of a URL entry', () => {
    expect(allowsHost("new URL('https://media.example.com:8443/**')")).toBe(
      false
    )
    expect(allowsHost("new URL('https://media.example.com:443/**')")).toBe(true)
  })

  it('matches wildcards as Next does, across dots', () => {
    expect(allowsHost("{ hostname: '*' }")).toBe(true)
    expect(allowsHost("{ hostname: '*.com' }")).toBe(true)
    expect(allowsHost("{ hostname: '' }")).toBe(false)
  })

  it('only looks inside remotePatterns, and needs a host to look for', () => {
    const config = "export default { a: [{ hostname: 'media.example.com' }] }"

    expect(setupOf({ [CONFIG]: config }).imageHostAllowed).toBe(false)
    expect(
      indexSite({
        paths: [CONFIG],
        contents: new Map([[CONFIG, fixture('ready/next.config.ts')]]),
      }).setup.imageHostAllowed
    ).toBe(false)
  })
})
