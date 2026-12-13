import { GraphQLError } from 'graphql'
import { beforeEach, describe, expect, it } from 'vitest'

import { LeadResolver } from '@/graphql/resolvers/LeadResolver'
import {
  CalendarSyncStatus,
  FilePlacement,
  LeadKind,
  LeadStatus,
  UserRole,
} from '@/graphql/schema'
import { createMockUser } from '@/tests/mocks/auth'
import {
  createMockLeadService,
  createMockUserService,
} from '@/tests/mocks/services'

const createMockLead = (overrides = {}) => ({
  id: 'lead-1',
  placeId: 'place-1',
  name: 'Good Plumbing',
  vertical: 'plumber',
  phone: null,
  address: null,
  city: 'Virginia Beach',
  state: 'VA',
  email: null,
  url: 'https://good.example.com',
  latitude: 36.85,
  longitude: -75.98,
  kind: LeadKind.Scored,
  reviewCount: 42,
  rating: 4.6,
  score: 48.5,
  previousScore: null,
  pitch: true,
  signals: { visual: 40, code: null },
  detectedFeatures: [],
  notes: null,
  screenshotFileId: null,
  siteContent: null,
  hasLogo: null,
  status: LeadStatus.New,
  firstSeenRunId: 'run-1',
  lastSeenRunId: 'run-1',
  projectRequestId: null,
  followUpAt: null,
  followUpEventId: null,
  followUpEventUrl: null,
  createdAt: new Date('2026-11-21T14:00:00.000Z'),
  updatedAt: new Date('2026-11-22T09:30:00.000Z'),
  ...overrides,
})

describe('LeadResolver', () => {
  let resolver: LeadResolver
  let leadService: ReturnType<typeof createMockLeadService>
  let userService: ReturnType<typeof createMockUserService>

  beforeEach(() => {
    leadService = createMockLeadService()
    userService = createMockUserService()
    resolver = new LeadResolver(leadService as never, userService as never)
  })

  describe('non-admins', () => {
    beforeEach(() => {
      userService.getCurrentUserWithAuth.mockResolvedValue(
        createMockUser({ role: 'client' })
      )
      userService.checkPermission.mockImplementation(() => {
        throw new GraphQLError('Admin permissions required', {
          extensions: { code: 'FORBIDDEN' },
        })
      })
    })

    it.each([
      ['leads', () => resolver.leads()],
      ['discoveryRuns', () => resolver.discoveryRuns()],
      [
        'setLeadStatus',
        () => resolver.setLeadStatus('lead-1', LeadStatus.Visited),
      ],
      ['leadActivity', () => resolver.leadActivity('lead-1')],
      [
        'scheduleLeadFollowUp',
        () =>
          resolver.scheduleLeadFollowUp(
            'lead-1',
            '2026-12-15T14:00:00.000Z',
            'America/New_York'
          ),
      ],
      [
        'syncLeadFollowUp',
        () => resolver.syncLeadFollowUp('lead-1', 'America/New_York'),
      ],
      ['lead', () => resolver.lead('lead-1')],
      [
        'convertLeadToProjectRequest',
        () => resolver.convertLeadToProjectRequest('lead-1', []),
      ],
      [
        'sendProjectRequestEmail',
        () => resolver.sendProjectRequestEmail('lead-1', 'owner@shop.com'),
      ],
    ])('%s rejects before touching the service', async (_, call) => {
      await expect(call()).rejects.toThrow('Admin permissions required')
      expect(userService.checkPermission).toHaveBeenCalledWith(
        expect.anything(),
        UserRole.Admin
      )
      expect(leadService.getLeads).not.toHaveBeenCalled()
      expect(leadService.getDiscoveryRuns).not.toHaveBeenCalled()
      expect(leadService.setLeadStatus).not.toHaveBeenCalled()
      expect(leadService.getLeadActivity).not.toHaveBeenCalled()
      expect(leadService.syncFollowUpToCalendar).not.toHaveBeenCalled()
      expect(leadService.getLead).not.toHaveBeenCalled()
      expect(leadService.convertLeadToProjectRequest).not.toHaveBeenCalled()
      expect(leadService.sendProjectRequestEmail).not.toHaveBeenCalled()
    })
  })

  describe('admins', () => {
    const admin = createMockUser({
      id: 'admin-1',
      role: 'admin',
      clerkId: 'user_clerk_1',
    })

    beforeEach(() => {
      userService.getCurrentUserWithAuth.mockResolvedValue(admin)
    })

    it('leads passes the filter through and returns ISO dates', async () => {
      leadService.getLeads.mockResolvedValue([createMockLead()])
      const filter = {
        runId: 'run-1',
        vertical: 'plumber',
        kind: LeadKind.Scored,
        scoreMin: 10,
        scoreMax: 80,
        status: [LeadStatus.New, LeadStatus.FollowUp],
        notVisited: true,
      }

      const result = await resolver.leads(filter)

      expect(leadService.getLeads).toHaveBeenCalledWith(filter)
      expect(result).toHaveLength(1)
      expect(result[0]).toMatchObject({
        id: 'lead-1',
        signals: { visual: 40, code: null },
        createdAt: '2026-11-21T14:00:00.000Z',
        updatedAt: '2026-11-22T09:30:00.000Z',
      })
    })

    it('screenshotUrl resolves a presigned URL from the screenshot file', async () => {
      leadService.getScreenshotUrl.mockResolvedValue('https://r2.example.com/shot.webp?sig=1')
      leadService.getLead.mockResolvedValue(
        createMockLead({ screenshotFileId: 'file-1' })
      )
      const lead = await resolver.lead('lead-1')

      expect(lead.screenshotFileId).toBe('file-1')
      await expect(resolver.screenshotUrl(lead)).resolves.toBe(
        'https://r2.example.com/shot.webp?sig=1'
      )
      expect(leadService.getScreenshotUrl).toHaveBeenCalledWith('file-1')
    })

    it('leads without a filter asks for everything', async () => {
      leadService.getLeads.mockResolvedValue([])

      await expect(resolver.leads()).resolves.toEqual([])
      expect(leadService.getLeads).toHaveBeenCalledWith(undefined)
    })

    it('discoveryRuns returns runs with ISO dates', async () => {
      leadService.getDiscoveryRuns.mockResolvedValue([
        {
          id: 'run-1',
          externalRunId: 'virginia-beach-va-2026-11-21',
          city: 'Virginia Beach',
          state: 'VA',
          area: { kind: 'city', city: 'Virginia Beach', state: 'VA' },
          scanRequestId: null,
          ranAt: new Date('2026-11-21T14:00:00.000Z'),
          pitchThreshold: 81,
          schemaVersion: 1,
          leadCount: 100,
          pitchCount: 30,
          greenfieldCount: 10,
          unreachableCount: 5,
          foundCount: 120,
          filteredCount: 20,
          skippedKnownCount: 0,
          truncatedQueries: [],
          costUsd: null,
          pushedBy: null,
          createdAt: new Date('2026-11-21T15:00:00.000Z'),
        },
      ])

      const [run] = await resolver.discoveryRuns()

      expect(run).toMatchObject({
        id: 'run-1',
        ranAt: '2026-11-21T14:00:00.000Z',
        createdAt: '2026-11-21T15:00:00.000Z',
      })
    })

    it('setLeadStatus records the change as the current admin', async () => {
      leadService.setLeadStatus.mockResolvedValue(
        createMockLead({ status: LeadStatus.Pitched })
      )

      const result = await resolver.setLeadStatus(
        'lead-1',
        LeadStatus.Pitched,
        '  Owner wants a quote  '
      )

      expect(leadService.setLeadStatus).toHaveBeenCalledWith({
        leadId: 'lead-1',
        status: LeadStatus.Pitched,
        note: 'Owner wants a quote',
        userId: 'admin-1',
      })
      expect(result).toMatchObject({ id: 'lead-1', status: LeadStatus.Pitched })
    })

    it('leadActivity returns entries with ISO dates', async () => {
      leadService.getLeadActivity.mockResolvedValue([
        {
          id: 'a1',
          leadId: 'lead-1',
          status: LeadStatus.FollowUp,
          note: 'Call back',
          followUpAt: new Date('2026-12-15T14:00:00.000Z'),
          createdBy: 'admin-1',
          createdAt: new Date('2026-12-08T18:00:00.000Z'),
        },
      ])

      await expect(resolver.leadActivity('lead-1')).resolves.toEqual([
        {
          id: 'a1',
          status: LeadStatus.FollowUp,
          note: 'Call back',
          followUpAt: '2026-12-15T14:00:00.000Z',
          createdAt: '2026-12-08T18:00:00.000Z',
        },
      ])
    })

    it('scheduleLeadFollowUp saves the date then syncs as the admin', async () => {
      const followUpAt = new Date('2026-12-15T14:00:00.000Z')
      const saved = createMockLead({ status: LeadStatus.FollowUp, followUpAt })
      leadService.setLeadStatus.mockResolvedValue(saved)
      leadService.syncFollowUpToCalendar.mockResolvedValue({
        lead: { ...saved, followUpEventId: 'evt-1', followUpEventUrl: 'https://cal/1' },
        calendarStatus: CalendarSyncStatus.Synced,
      })

      const result = await resolver.scheduleLeadFollowUp(
        'lead-1',
        followUpAt.toISOString(),
        'America/New_York',
        ' Bring the quote '
      )

      expect(leadService.setLeadStatus).toHaveBeenCalledWith({
        leadId: 'lead-1',
        status: LeadStatus.FollowUp,
        note: 'Bring the quote',
        userId: 'admin-1',
        followUpAt,
      })
      expect(leadService.syncFollowUpToCalendar).toHaveBeenCalledWith({
        lead: saved,
        clerkUserId: 'user_clerk_1',
        timeZone: 'America/New_York',
      })
      expect(result.calendarStatus).toBe(CalendarSyncStatus.Synced)
      expect(result.lead).toMatchObject({
        followUpAt: '2026-12-15T14:00:00.000Z',
        followUpEventUrl: 'https://cal/1',
      })
      expect(result.lead).not.toHaveProperty('followUpEventId')
    })

    it.each([
      ['an invalid date', 'not a date', 'America/New_York'],
      ['an unknown time zone', '2026-12-15T14:00:00.000Z', 'Mars/Olympus'],
    ])('scheduleLeadFollowUp rejects %s', async (_, date, zone) => {
      await expect(
        resolver.scheduleLeadFollowUp('lead-1', date, zone)
      ).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } })
      expect(leadService.setLeadStatus).not.toHaveBeenCalled()
    })

    it('convertLeadToProjectRequest converts as the current admin', async () => {
      const images = [
        { url: 'https://good.example.com/logo.png', placement: FilePlacement.Logo },
      ]
      leadService.convertLeadToProjectRequest.mockResolvedValue({
        lead: createMockLead({ projectRequestId: 'request-1' }),
        projectRequest: { id: 'request-1' },
        failedImageUrls: ['https://good.example.com/hero.jpg'],
      })

      const result = await resolver.convertLeadToProjectRequest('lead-1', images)

      expect(leadService.convertLeadToProjectRequest).toHaveBeenCalledWith({
        leadId: 'lead-1',
        images,
        userId: 'admin-1',
      })
      expect(result).toMatchObject({
        lead: { id: 'lead-1', projectRequestId: 'request-1' },
        failedImageUrls: ['https://good.example.com/hero.jpg'],
      })
    })

    it('sendProjectRequestEmail sends as the current admin', async () => {
      leadService.sendProjectRequestEmail.mockResolvedValue(
        createMockLead({ status: LeadStatus.RequestSent, email: 'owner@shop.com' })
      )

      const result = await resolver.sendProjectRequestEmail(
        'lead-1',
        'owner@shop.com'
      )

      expect(leadService.sendProjectRequestEmail).toHaveBeenCalledWith({
        leadId: 'lead-1',
        email: 'owner@shop.com',
        userId: 'admin-1',
        userRole: 'admin',
      })
      expect(result).toMatchObject({ status: LeadStatus.RequestSent })
    })

    it('setLeadStatus stores a blank note as null', async () => {
      leadService.setLeadStatus.mockResolvedValue(createMockLead())

      await resolver.setLeadStatus('lead-1', LeadStatus.Visited, '   ')

      expect(leadService.setLeadStatus).toHaveBeenCalledWith(
        expect.objectContaining({ note: null })
      )
    })
  })
})
