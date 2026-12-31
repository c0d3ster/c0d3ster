import type { UserRecord } from '@/models'

/** What anyone may see about a user. The schema needs an email, so it is blanked instead of left out */
export const toPublicUser = ({
  id,
  firstName,
  lastName,
  avatarUrl,
  createdAt,
  updatedAt,
}: UserRecord): Omit<UserRecord, 'clerkId' | 'role'> => ({
  id,
  firstName,
  lastName,
  avatarUrl,
  createdAt,
  updatedAt,
  email: '',
})
