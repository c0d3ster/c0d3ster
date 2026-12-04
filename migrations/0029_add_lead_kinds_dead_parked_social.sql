ALTER TYPE "public"."lead_kind" ADD VALUE 'dead_site' BEFORE 'unreachable';--> statement-breakpoint
ALTER TYPE "public"."lead_kind" ADD VALUE 'parked_domain' BEFORE 'unreachable';--> statement-breakpoint
ALTER TYPE "public"."lead_kind" ADD VALUE 'social_page' BEFORE 'unreachable';