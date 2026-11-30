-- Seed the first Instagram account and enable the instagram source (was created disabled).
INSERT INTO "instagram_accounts" ("username", "label") VALUES ('maganginfo_', 'Info magang') ON CONFLICT ("username") DO NOTHING;--> statement-breakpoint
UPDATE "sources" SET "enabled" = true WHERE "name" = 'instagram';
