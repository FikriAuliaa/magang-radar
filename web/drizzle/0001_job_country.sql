ALTER TABLE "jobs" ADD COLUMN "country" text;--> statement-breakpoint
CREATE INDEX "jobs_country_idx" ON "jobs" USING btree ("country");