import type { SiteSetup, SiteSlot } from '@/models'

import { indexSourceFile } from './indexSourceFile'
import { readSiteSetup, SETUP_FILES } from './siteSetup'

// Bump when a change to the indexer should make saved manifests be built again
export const INDEX_VERSION = 1

export const MAX_FILES = 200
export const MAX_FILE_BYTES = 200 * 1024
export const MAX_SLOTS = 2000

const SKIPPED_FOLDERS = new Set(['api', '(auth)', '__tests__'])

const isSourcePath = (path: string): boolean => {
  const inScope =
    /^src\/(?:app|components)\/.+\.tsx$/.test(path) ||
    /^src\/data\/.+\.tsx?$/.test(path)
  if (!inScope || /\.(?:test|spec|d)\.tsx?$/.test(path)) return false
  return !path.split('/').some((folder) => SKIPPED_FOLDERS.has(folder))
}

// Pages, then the data they show, then layouts, then components, so the caps cut the least
// important files
const rank = (path: string): number => {
  if (/^src\/app\/(?:.+\/)?page\.tsx$/.test(path)) return 0
  if (path.startsWith('src/data/')) return 1
  return path.startsWith('src/app/') ? 2 : 3
}

const byImportance = (a: string, b: string): number => {
  if (rank(a) !== rank(b)) return rank(a) - rank(b)
  // Not localeCompare, whose order depends on the machine
  return a < b ? -1 : Number(a > b)
}

type SourceSelection = {
  // Files to index, most important first
  indexed: string[]
  // Files left out by the file cap
  skipped: string[]
  // Everything to read from the repo: the indexed files and the ones the setup flags need
  toRead: string[]
}

/** Picks which of a repo's files to read, before any content is fetched. */
export const selectSourcePaths = (paths: string[]): SourceSelection => {
  const sources = [...new Set(paths)].filter(isSourcePath).sort(byImportance)
  const indexed = sources.slice(0, MAX_FILES)
  const setupFiles = SETUP_FILES.filter((path) => paths.includes(path))
  return {
    indexed,
    skipped: sources.slice(MAX_FILES),
    toRead: [...new Set([...indexed, ...setupFiles])],
  }
}

// What the index is missing. Everything empty and zero means nothing was left out.
type SiteIndexGaps = {
  // Over MAX_FILES
  skippedFiles: string[]
  // Over MAX_FILE_BYTES
  oversizedFiles: string[]
  // Syntax errors
  unparsedFiles: string[]
  // Selected, but not in `contents`
  missingFiles: string[]
  // Over MAX_SLOTS
  droppedSlots: number
}

type SiteIndex = {
  slots: SiteSlot[]
  setup: SiteSetup
  gaps: SiteIndexGaps
}

type IndexSiteInput = {
  // Every path in the repo
  paths: string[]
  // File contents by path, for at least the `toRead` paths of `selectSourcePaths`
  contents: ReadonlyMap<string, string>
  // Host of R2_MEDIA_URL, such as media.example.com
  mediaHost?: string
}

/** Indexes a client repo: its editable slots, its editor setup, and anything left out. */
export const indexSite = ({
  paths,
  contents,
  mediaHost,
}: IndexSiteInput): SiteIndex => {
  const { indexed, skipped } = selectSourcePaths(paths)
  const slots: SiteSlot[] = []
  const gaps: SiteIndexGaps = {
    skippedFiles: skipped,
    oversizedFiles: [],
    unparsedFiles: [],
    missingFiles: [],
    droppedSlots: 0,
  }

  for (const path of indexed) {
    const content = contents.get(path)
    if (content === undefined) {
      gaps.missingFiles.push(path)
      continue
    }
    if (new TextEncoder().encode(content).length > MAX_FILE_BYTES) {
      gaps.oversizedFiles.push(path)
      continue
    }
    const file = indexSourceFile({ path, content })
    if (!file.parsed) gaps.unparsedFiles.push(path)
    slots.push(...file.slots)
  }

  gaps.droppedSlots = Math.max(0, slots.length - MAX_SLOTS)
  return {
    slots: slots.slice(0, MAX_SLOTS),
    setup: readSiteSetup({ paths, contents, mediaHost }),
    gaps,
  }
}
