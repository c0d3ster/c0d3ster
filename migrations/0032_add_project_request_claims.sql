ALTER TABLE "project_requests" ALTER COLUMN "user_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "project_requests" ADD COLUMN "contact_email" varchar(255);--> statement-breakpoint
ALTER TABLE "project_requests" ADD COLUMN "claim_token" varchar(64);--> statement-breakpoint
ALTER TABLE "project_requests" ADD COLUMN "created_by" uuid;--> statement-breakpoint
ALTER TABLE "project_requests" ADD COLUMN "claimed_at" timestamp;--> statement-breakpoint
ALTER TABLE "project_requests" ADD CONSTRAINT "project_requests_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_project_requests_created_by" ON "project_requests" USING btree ("created_by");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_project_requests_claim_token" ON "project_requests" USING btree ("claim_token");--> statement-breakpoint
CREATE INDEX "idx_project_requests_contact_email" ON "project_requests" USING btree (lower("contact_email"));