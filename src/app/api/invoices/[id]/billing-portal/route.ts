import 'reflect-metadata'

import type { NextRequest } from 'next/server'

import { auth } from '@clerk/nextjs/server'
import { eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'

import { db } from '@/libs/DB'
import { Env } from '@/libs/Env'
import { logger } from '@/libs/Logger'
import { users } from '@/models'
import { subscriptionService } from '@/services'

type RouteContext = { params: Promise<{ id: string }> }

const errorResponse = (error: string, status: number): NextResponse =>
  NextResponse.json({ error }, { status })

export const POST = async (
  request: NextRequest,
  { params }: RouteContext
): Promise<NextResponse> => {
  const { userId } = await auth()
  if (!userId) return errorResponse('Unauthorized', 401)

  try {
    const user = await db.query.users.findFirst({
      where: eq(users.clerkId, userId),
    })
    if (!user) return errorResponse('User not found', 404)

    const { id } = await params
    const subscription = await subscriptionService.getInvoiceSubscription(id)
    // Same response for missing and not-yours so invoice ids can't be probed
    if (!subscription || subscription.clientId !== user.id) {
      return errorResponse('Plan not found', 404)
    }

    const baseUrl = Env.NEXT_PUBLIC_APP_URL ?? request.nextUrl.origin
    const url = await subscriptionService.createPortalUrl(
      subscription,
      `${baseUrl}/dashboard/invoices/${id}`
    )
    return NextResponse.json({ url })
  } catch (error) {
    logger.error('Failed to create billing portal session', { error })
    return errorResponse('Failed to open billing', 500)
  }
}
