CREATE TYPE "public"."site_edit_source" AS ENUM('manual', 'ai', 'revert');--> statement-breakpoint
CREATE TYPE "public"."site_edit_status" AS ENUM('draft', 'generating', 'publishing', 'awaiting_approval', 'published', 'failed', 'held', 'discarded');--> statement-breakpoint
CREATE TABLE "site_edits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"created_by" uuid NOT NULL,
	"source" "site_edit_source" NOT NULL,
	"status" "site_edit_status" DEFAULT 'draft' NOT NULL,
	"changes" json DEFAULT '[]'::json NOT NULL,
	"prompt" text,
	"dispatches" json DEFAULT '[]'::json NOT NULL,
	"base_sha" varchar(40),
	"branch" varchar(255),
	"pr_number" integer,
	"head_sha" varchar(40),
	"merged_sha" varchar(40),
	"preview_url" text,
	"error" text,
	"publish_started_at" timestamp,
	"published_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "site_manifests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"commit_sha" varchar(40) NOT NULL,
	"slots" json NOT NULL,
	"setup" json NOT NULL,
	"indexed_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "site_manifests_project_id_unique" UNIQUE("project_id")
);
--> statement-breakpoint
ALTER TABLE "site_edits" ADD CONSTRAINT "site_edits_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_edits" ADD CONSTRAINT "site_edits_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_manifests" ADD CONSTRAINT "site_manifests_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_site_edits_project_id" ON "site_edits" USING btree ("project_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_site_edits_open_draft" ON "site_edits" USING btree ("project_id") WHERE "site_edits"."status" = 'draft';