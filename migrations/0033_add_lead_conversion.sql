ALTER TYPE "public"."file_placement" ADD VALUE 'logo';--> statement-breakpoint
ALTER TABLE "leads" DROP CONSTRAINT "leads_logo_file_id_files_id_fk";
--> statement-breakpoint
ALTER TABLE "leads" DROP CONSTRAINT "leads_hero_file_id_files_id_fk";
--> statement-breakpoint
ALTER TABLE "files" ADD COLUMN "project_request_id" uuid;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "site_content" json;--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_project_request_id_project_requests_id_fk" FOREIGN KEY ("project_request_id") REFERENCES "public"."project_requests"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_files_project_request_id" ON "files" USING btree ("project_request_id");--> statement-breakpoint
ALTER TABLE "leads" DROP COLUMN "logo_file_id";--> statement-breakpoint
ALTER TABLE "leads" DROP COLUMN "hero_file_id";