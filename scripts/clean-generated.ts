// Codegen's afterAllFileWrite hook. typescript-react-apollo always emits
// `import type * as Apollo from '@apollo/client'`, unused with hooks from
// '@apollo/client/react', and puts no blank line after its imports. ESLint
// fixed both, but loading the ESLint config takes ~30s, so a watcher left the
// raw file on disk for that long after every regeneration. This does the same
// two edits in well under a second.
import { readFileSync, writeFileSync } from 'node:fs'

const UNUSED_APOLLO = /^import type \* as Apollo from '@apollo\/client';?\r?\n/m

const cleanGenerated = (source: string): string => {
  const withoutApollo = /\bApollo\./.test(source.replace(UNUSED_APOLLO, ''))
    ? source
    : source.replace(UNUSED_APOLLO, '')
  const lines = withoutApollo.split('\n')
  const lastImport = lines.findLastIndex((line) => line.startsWith('import '))

  if (lastImport === -1 || lines[lastImport + 1]?.trim() === '') {
    return withoutApollo
  }

  lines.splice(lastImport + 1, 0, '')

  return lines.join('\n')
}

const main = (files: string[]): void => {
  files.forEach((file) => {
    const source = readFileSync(file, 'utf8')
    const cleaned = cleanGenerated(source)

    if (cleaned !== source) {
      writeFileSync(file, cleaned)
    }
  })
}

main(process.argv.slice(2))
