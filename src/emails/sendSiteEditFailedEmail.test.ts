import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, expect, it, vi } from 'vitest'

import { SUPPORT_EMAIL } from '@/constants'

import { sendSiteEditFailedEmail } from './sendSiteEditFailedEmail'

const send = vi.hoisted(() => vi.fn())
vi.mock('resend', () => ({
  Resend: vi.fn().mockImplementation(() => ({ emails: { send } })),
}))

const input = {
  projectName: 'Acme',
  reason: 'Checks failed: build',
  isMerged: false,
  editId: 'edit-1',
  pullRequestUrl: 'https://github.com/c0d3ster/acme/pull/7',
}

beforeEach(() => {
  vi.stubEnv('RESEND_API_KEY', 're_test')
  send.mockResolvedValue({ error: null })
})

it('tells the admin why it failed and where to look', async () => {
  await sendSiteEditFailedEmail(input)

  const email = send.mock.calls[0]?.[0]
  const html = renderToStaticMarkup(email.react)

  expect(email.to).toEqual([SUPPORT_EMAIL])
  expect(email.subject).toBe('Site edit failed: Acme')
  expect(html).toContain('Checks failed: build')
  expect(html).toContain(input.pullRequestUrl)
  expect(html).toContain('the live site is unchanged')
})

it('says when the change is already merged', async () => {
  await sendSiteEditFailedEmail({ ...input, isMerged: true })

  const html = renderToStaticMarkup(send.mock.calls[0]?.[0].react)

  expect(html).toContain('already merged')
})

it('throws when the email is rejected', async () => {
  send.mockResolvedValue({ error: { message: 'bad key' } })

  await expect(sendSiteEditFailedEmail(input)).rejects.toThrow('bad key')
})
