ALTER TABLE "project_files" RENAME TO "files";--> statement-breakpoint
CREATE TYPE "public"."lead_kind" AS ENUM('scored', 'greenfield', 'unreachable');--> statement-breakpoint
CREATE TYPE "public"."lead_status" AS ENUM('new', 'visited', 'pitched', 'follow_up', 'request_sent', 'won', 'not_interested', 'do_not_contact');--> statement-breakpoint
CREATE TABLE "discovery_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"external_run_id" varchar(255) NOT NULL,
	"city" varchar(255),
	"state" varchar(100),
	"area" json NOT NULL,
	"scan_request_id" uuid,
	"ran_at" timestamp NOT NULL,
	"pitch_threshold" integer NOT NULL,
	"schema_version" integer NOT NULL,
	"lead_count" integer DEFAULT 0 NOT NULL,
	"pitch_count" integer DEFAULT 0 NOT NULL,
	"greenfield_count" integer DEFAULT 0 NOT NULL,
	"unreachable_count" integer DEFAULT 0 NOT NULL,
	"found_count" integer DEFAULT 0 NOT NULL,
	"filtered_count" integer DEFAULT 0 NOT NULL,
	"skipped_known_count" integer DEFAULT 0 NOT NULL,
	"truncated_queries" json DEFAULT '[]'::json NOT NULL,
	"cost_usd" numeric(10, 2),
	"pushed_by" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "uq_discovery_runs_external_run_id" UNIQUE("external_run_id")
);
--> statement-breakpoint
CREATE TABLE "lead_activity" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lead_id" uuid NOT NULL,
	"status" "lead_status" NOT NULL,
	"note" text,
	"created_by" uuid NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "leads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"place_id" varchar(255) NOT NULL,
	"name" varchar(255) NOT NULL,
	"vertical" varchar(100),
	"phone" varchar(50),
	"address" varchar(500),
	"city" varchar(255),
	"state" varchar(100),
	"email" varchar(255),
	"url" text,
	"latitude" double precision,
	"longitude" double precision,
	"kind" "lead_kind" NOT NULL,
	"review_count" integer DEFAULT 0 NOT NULL,
	"rating" numeric(2, 1),
	"score" numeric(5, 2),
	"previous_score" numeric(5, 2),
	"pitch" boolean,
	"signals" json,
	"detected_features" json,
	"notes" text,
	"screenshot_file_id" uuid,
	"logo_file_id" uuid,
	"hero_file_id" uuid,
	"has_logo" boolean,
	"status" "lead_status" DEFAULT 'new' NOT NULL,
	"first_seen_run_id" uuid NOT NULL,
	"last_seen_run_id" uuid NOT NULL,
	"project_request_id" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "uq_leads_place_id" UNIQUE("place_id")
);
--> statement-breakpoint
ALTER TABLE "files" DROP CONSTRAINT "project_files_project_id_projects_id_fk";
--> statement-breakpoint
ALTER TABLE "files" DROP CONSTRAINT "project_files_uploaded_by_users_id_fk";
--> statement-breakpoint
DROP INDEX "idx_project_files_project_id";--> statement-breakpoint
DROP INDEX "idx_project_files_uploaded_by";--> statement-breakpoint
ALTER TABLE "files" ALTER COLUMN "project_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "files" ALTER COLUMN "uploaded_by" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "discovery_runs" ADD CONSTRAINT "discovery_runs_pushed_by_users_id_fk" FOREIGN KEY ("pushed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead_activity" ADD CONSTRAINT "lead_activity_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead_activity" ADD CONSTRAINT "lead_activity_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_screenshot_file_id_files_id_fk" FOREIGN KEY ("screenshot_file_id") REFERENCES "public"."files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_logo_file_id_files_id_fk" FOREIGN KEY ("logo_file_id") REFERENCES "public"."files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_hero_file_id_files_id_fk" FOREIGN KEY ("hero_file_id") REFERENCES "public"."files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_first_seen_run_id_discovery_runs_id_fk" FOREIGN KEY ("first_seen_run_id") REFERENCES "public"."discovery_runs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_last_seen_run_id_discovery_runs_id_fk" FOREIGN KEY ("last_seen_run_id") REFERENCES "public"."discovery_runs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_project_request_id_project_requests_id_fk" FOREIGN KEY ("project_request_id") REFERENCES "public"."project_requests"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_lead_activity_lead_id" ON "lead_activity" USING btree ("lead_id");--> statement-breakpoint
CREATE INDEX "idx_leads_location" ON "leads" USING btree ("latitude","longitude");--> statement-breakpoint
CREATE INDEX "idx_leads_status" ON "leads" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_leads_last_seen_run_id" ON "leads" USING btree ("last_seen_run_id");--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_uploaded_by_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_files_project_id" ON "files" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "idx_files_uploaded_by" ON "files" USING btree ("uploaded_by");