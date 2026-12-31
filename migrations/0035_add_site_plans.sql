CREATE TYPE "public"."site_plan" AS ENUM('hosted', 'maintained', 'managed');--> statement-breakpoint
CREATE TABLE "project_subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"client_id" uuid NOT NULL,
	"invoice_id" uuid NOT NULL,
	"plan" "site_plan" NOT NULL,
	"monthly_price" numeric(10, 2) NOT NULL,
	"stripe_customer_id" text NOT NULL,
	"stripe_subscription_id" text NOT NULL,
	"status" varchar(30) NOT NULL,
	"current_period_end" timestamp,
	"cancel_at_period_end" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "project_subscriptions_stripe_subscription_id_unique" UNIQUE("stripe_subscription_id")
);
--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "plan" "site_plan";--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "plan_monthly_price" numeric(10, 2);--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "plan_start_date" date;--> statement-breakpoint
ALTER TABLE "project_subscriptions" ADD CONSTRAINT "project_subscriptions_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_subscriptions" ADD CONSTRAINT "project_subscriptions_client_id_users_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_subscriptions" ADD CONSTRAINT "project_subscriptions_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_project_subscriptions_project_id" ON "project_subscriptions" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "idx_project_subscriptions_invoice_id" ON "project_subscriptions" USING btree ("invoice_id");