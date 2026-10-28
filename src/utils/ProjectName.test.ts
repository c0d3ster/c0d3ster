import { beforeEach, describe, expect, it, vi } from 'vitest'

import { db } from '@/libs/DB'

import { assertProjectNameAvailable, mapSlugConflict } from './ProjectName'

describe('assertProjectNameAvailable', () => {
  const mockFindMany = vi.mocked(db.query.projects.findMany)

  beforeEach(() => {
    vi.clearAllMocks()
    mockFindMany.mockResolvedValue([
      { id: 'a', projectName: 'Synthetic Daily' },
      { id: 'b', projectName: 'Other Project' },
    ] as Awaited<ReturnType<typeof db.query.projects.findMany>>)
  })

  it('should resolve when no project has the same slug', async () => {
    await expect(
      assertProjectNameAvailable('Brand New Project')
    ).resolves.toBeUndefined()
  })

  it('should throw DUPLICATE_SLUG for an identical name', async () => {
    await expect(
      assertProjectNameAvailable('Synthetic Daily')
    ).rejects.toMatchObject({ extensions: { code: 'DUPLICATE_SLUG' } })
  })

  it('should throw when only the casing or punctuation differs', async () => {
    await expect(
      assertProjectNameAvailable('  synthetic   DAILY!! ')
    ).rejects.toMatchObject({ extensions: { code: 'DUPLICATE_SLUG' } })
  })

  it('should allow a project to keep its own name', async () => {
    await expect(
      assertProjectNameAvailable('Synthetic Daily', 'a')
    ).resolves.toBeUndefined()
  })

  it('should still reject a name used by a different project when excluding one', async () => {
    await expect(
      assertProjectNameAvailable('Other Project', 'a')
    ).rejects.toMatchObject({ extensions: { code: 'DUPLICATE_SLUG' } })
  })
})

describe('mapSlugConflict', () => {
  const uniqueViolation = (constraint: string) =>
    Object.assign(new Error('duplicate key value'), {
      code: '23505',
      constraint,
    })

  it('should pass the result through when the write succeeds', async () => {
    await expect(mapSlugConflict(Promise.resolve('ok'))).resolves.toBe('ok')
  })

  it('should turn a slug index violation into DUPLICATE_SLUG', async () => {
    await expect(
      mapSlugConflict(Promise.reject(uniqueViolation('uq_projects_slug')))
    ).rejects.toMatchObject({ extensions: { code: 'DUPLICATE_SLUG' } })
  })

  it('should find the violation on the cause of a wrapped error', async () => {
    const wrapped = new Error('Failed query', {
      cause: uniqueViolation('uq_projects_slug'),
    })

    await expect(mapSlugConflict(Promise.reject(wrapped))).rejects.toMatchObject(
      { extensions: { code: 'DUPLICATE_SLUG' } }
    )
  })

  it('should leave violations of other constraints alone', async () => {
    const other = uniqueViolation('users_email_unique')

    await expect(mapSlugConflict(Promise.reject(other))).rejects.toBe(other)
  })

  it('should leave unrelated errors alone', async () => {
    const failure = new Error('connection lost')

    await expect(mapSlugConflict(Promise.reject(failure))).rejects.toBe(failure)
  })
})
