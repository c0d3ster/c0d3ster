import {
  boolean,
  decimal,
  index,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core'

import { sitePlanEnum } from './enums'
import { invoices } from './invoices'
import { projects } from './projects'
import { users } from './users'

// A project's monthly site plan. Written only by the Stripe webhook, one row per Stripe subscription.
export const projectSubscriptions = pgTable(
  'project_subscriptions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    // No cascade: billing history must survive project/client edits and removals
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id),
    clientId: uuid('client_id')
      .notNull()
      .references(() => users.id),
    // The invoice whose checkout started the plan
    invoiceId: uuid('invoice_id')
      .notNull()
      .references(() => invoices.id),
    plan: sitePlanEnum('plan').notNull(),
    monthlyPrice: decimal('monthly_price', {
      precision: 10,
      scale: 2,
      mode: 'number',
    }).notNull(),
    stripeCustomerId: text('stripe_customer_id').notNull(),
    stripeSubscriptionId: text('stripe_subscription_id').notNull().unique(),
    // Stripe's own status string, e.g. trialing, active, past_due, canceled
    status: varchar('status', { length: 30 }).notNull(),
    currentPeriodEnd: timestamp('current_period_end'),
    cancelAtPeriodEnd: boolean('cancel_at_period_end').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { mode: 'date' })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => ({
    projectIdIdx: index('idx_project_subscriptions_project_id').on(
      table.projectId
    ),
    invoiceIdIdx: index('idx_project_subscriptions_invoice_id').on(
      table.invoiceId
    ),
  })
)

export type ProjectSubscriptionRecord = typeof projectSubscriptions.$inferSelect
