CREATE TYPE "public"."instagram_status" AS ENUM('ok', 'not_found', 'not_business', 'error');--> statement-breakpoint
CREATE TABLE "instagram_accounts" (
	"id" serial PRIMARY KEY NOT NULL,
	"username" text NOT NULL,
	"label" text,
	"enabled" boolean DEFAULT true NOT NULL,
	"last_media_id" text,
	"last_checked_at" timestamp with time zone,
	"last_status" "instagram_status",
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "instagram_accounts_username_unique" UNIQUE("username")
);
