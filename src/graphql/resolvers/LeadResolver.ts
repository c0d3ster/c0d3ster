import { Arg, ID, Mutation, Query, Resolver } from 'type-graphql'

import type { DiscoveryRunRecord, LeadRecord, UserRecord } from '@/models'
import type { LeadService, UserService } from '@/services'

import {
  DiscoveryRun,
  Lead,
  LeadFilter,
  LeadStatus,
  UserRole,
} from '@/graphql/schema'

// Dates are exposed as ISO strings, matching the rest of the schema
const toLead = ({ createdAt, updatedAt, ...lead }: LeadRecord): Lead => ({
  ...lead,
  createdAt: createdAt.toISOString(),
  updatedAt: updatedAt.toISOString(),
})

const toDiscoveryRun = ({
  ranAt,
  createdAt,
  ...run
}: DiscoveryRunRecord): DiscoveryRun => ({
  ...run,
  ranAt: ranAt.toISOString(),
  createdAt: createdAt.toISOString(),
})

// Admin only: leads are prospects, never shown to clients
@Resolver(() => Lead)
export class LeadResolver {
  constructor(
    private leadService: LeadService,
    private userService: UserService
  ) {}

  @Query(() => [Lead])
  async leads(
    @Arg('filter', () => LeadFilter, { nullable: true }) filter?: LeadFilter | null
  ): Promise<Lead[]> {
    await this.requireAdmin()
    const leads = await this.leadService.getLeads(filter)
    return leads.map(toLead)
  }

  @Query(() => [DiscoveryRun])
  async discoveryRuns(): Promise<DiscoveryRun[]> {
    await this.requireAdmin()
    const runs = await this.leadService.getDiscoveryRuns()
    return runs.map(toDiscoveryRun)
  }

  @Mutation(() => Lead)
  async setLeadStatus(
    @Arg('leadId', () => ID) leadId: string,
    @Arg('status', () => LeadStatus) status: LeadStatus,
    @Arg('note', () => String, { nullable: true }) note?: string
  ): Promise<Lead> {
    const currentUser = await this.requireAdmin()
    const lead = await this.leadService.setLeadStatus({
      leadId,
      status,
      note: note?.trim() || null,
      userId: currentUser.id,
    })
    return toLead(lead)
  }

  private async requireAdmin(): Promise<UserRecord> {
    const currentUser = await this.userService.getCurrentUserWithAuth()
    this.userService.checkPermission(currentUser, UserRole.Admin)
    return currentUser
  }
}
