import { GraphQLError } from 'graphql'
import { beforeEach, describe, expect, it } from 'vitest'

import { LeadResolver } from '@/graphql/resolvers/LeadResolver'
import { LeadKind, LeadStatus, UserRole } from '@/graphql/schema'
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
  logoFileId: null,
  heroFileId: null,
  hasLogo: null,
  status: LeadStatus.New,
  firstSeenRunId: 'run-1',
  lastSeenRunId: 'run-1',
  projectRequestId: null,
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
    ])('%s rejects before touching the service', async (_, call) => {
      await expect(call()).rejects.toThrow('Admin permissions required')
      expect(userService.checkPermission).toHaveBeenCalledWith(
        expect.anything(),
        UserRole.Admin
      )
      expect(leadService.getLeads).not.toHaveBeenCalled()
      expect(leadService.getDiscoveryRuns).not.toHaveBeenCalled()
      expect(leadService.setLeadStatus).not.toHaveBeenCalled()
    })
  })

  describe('admins', () => {
    const admin = createMockUser({ id: 'admin-1', role: 'admin' })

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

    it('setLeadStatus stores a blank note as null', async () => {
      leadService.setLeadStatus.mockResolvedValue(createMockLead())

      await resolver.setLeadStatus('lead-1', LeadStatus.Visited, '   ')

      expect(leadService.setLeadStatus).toHaveBeenCalledWith(
        expect.objectContaining({ note: null })
      )
    })
  })
})
