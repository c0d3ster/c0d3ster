-- Every run stored so far used the 81 pitch cutoff, so their maybe tier is 81 up to 86
ALTER TABLE "discovery_runs" ADD COLUMN "maybe_threshold" integer;--> statement-breakpoint
UPDATE "discovery_runs" SET "maybe_threshold" = 86;--> statement-breakpoint
ALTER TABLE "discovery_runs" ALTER COLUMN "maybe_threshold" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "discovery_runs" ADD COLUMN "maybe_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
-- Backfill from the leads each run last saw: scored, not a pitch, and below the maybe cutoff
UPDATE "discovery_runs" AS r SET "maybe_count" = (
  SELECT count(*) FROM "leads" AS l
  WHERE l."last_seen_run_id" = r."id"
    AND l."pitch" = false
    AND l."score" IS NOT NULL
    AND l."score" < r."maybe_threshold"
);
