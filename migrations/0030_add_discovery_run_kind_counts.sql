ALTER TABLE "discovery_runs" ADD COLUMN "dead_site_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "discovery_runs" ADD COLUMN "parked_domain_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "discovery_runs" ADD COLUMN "social_page_count" integer DEFAULT 0 NOT NULL;