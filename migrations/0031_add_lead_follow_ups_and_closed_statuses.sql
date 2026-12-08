ALTER TYPE "public"."lead_status" ADD VALUE 'invalid';--> statement-breakpoint
ALTER TYPE "public"."lead_status" ADD VALUE 'pass';--> statement-breakpoint
ALTER TABLE "lead_activity" ADD COLUMN "follow_up_at" timestamp;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "follow_up_at" timestamp;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "follow_up_event_id" varchar(255);--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "follow_up_event_url" text;