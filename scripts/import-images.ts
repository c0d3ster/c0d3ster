/**
 * Import a folder of photos as a project's files, served from the public media bucket.
 *
 *   pnpm import-images <folder> --project <id>        your local (dev) setup
 *   pnpm import-images:prod <folder> --project <id>   production, from .env.production.local
 *
 * Any folder of JPG, PNG, WebP or GIF files works. An optional images.json in it,
 * [{ "file": "a.jpg", "alt": "A kitchen" }], adds captions. Photos end up at
 * <R2_MEDIA_URL>/sites/<project id>/<file>. Safe to run again.
 */
import 'reflect-metadata'
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import { parseArgs } from 'node:util'
import { z } from 'zod'

const LIST_FILE = 'images.json'
const PHOTO = /\.(?:jpe?g|png|webp|gif)$/i

const listSchema = z.array(
  z.object({ file: z.string(), alt: z.string().optional() })
)

const readCaptions = async (
  folder: string,
  entries: string[]
): Promise<Map<string, string | undefined>> => {
  if (!entries.includes(LIST_FILE)) return new Map()
  const list = listSchema.parse(
    JSON.parse(await readFile(path.join(folder, LIST_FILE), 'utf8'))
  )
  return new Map(list.map(({ file, alt }) => [file, alt]))
}

const main = async (): Promise<void> => {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { project: { type: 'string' } },
  })
  const [folder] = positionals
  const projectId = z.uuid().safeParse(values.project)
  if (!folder || !projectId.success) {
    throw new Error('Usage: pnpm import-images <folder> --project <project id>')
  }

  const entries = await readdir(folder)
  const captions = await readCaptions(folder, entries)
  const photos = entries.filter((name) => PHOTO.test(name)).sort()
  if (photos.length === 0) throw new Error(`No photos in ${folder}`)

  // Loaded late, so a usage mistake doesn't need a working environment
  const { FileService } = await import('../src/services/FileService')
  const fileService = new FileService()

  let added = 0
  const failures: string[] = []
  for (const [index, fileName] of photos.entries()) {
    try {
      const result = await fileService.storeSiteImage(projectId.data, {
        fileName,
        buffer: await readFile(path.join(folder, fileName)),
        caption: captions.get(fileName),
      })
      if (result.added) added += 1
      if (index === 0) console.log(`First photo: ${result.publicUrl}`)
    } catch (error) {
      failures.push(
        `${fileName}: ${error instanceof Error ? error.message : String(error)}`
      )
      // The same error three times in a row is the setup, not the photos
      const lastThree = failures.slice(-3).map((line) => line.split(': ')[1])
      if (lastThree.length === 3 && new Set(lastThree).size === 1) break
    }
    if ((index + 1) % 10 === 0) console.log(`${index + 1}/${photos.length}`)
  }

  console.log(
    `${added} added, ${photos.length - added - failures.length} already there or not tried, ${failures.length} failed`
  )
  if (failures.length > 0) throw new Error(failures.join('\n'))
}

main()
  // The database pool would keep the process open
  .then(() => process.exit(0))
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  })
