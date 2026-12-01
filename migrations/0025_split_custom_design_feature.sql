UPDATE "projects" SET "features" = replace("features"::text, '"custom_design"', '"site_design"')::json WHERE "features"::text LIKE '%"custom_design"%';--> statement-breakpoint
UPDATE "project_requests" SET "features" = replace("features"::text, '"custom_design"', '"site_design"')::json WHERE "features"::text LIKE '%"custom_design"%';
