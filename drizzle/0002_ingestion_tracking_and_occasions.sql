CREATE TYPE "public"."ingest_run_mode" AS ENUM('normal', 'forced', 'targeted');--> statement-breakpoint
CREATE TYPE "public"."row_origin" AS ENUM('seed', 'ingest');--> statement-breakpoint
ALTER TYPE "public"."ingest_run_status" ADD VALUE 'partial';--> statement-breakpoint
DROP INDEX "ingest_runs_source_release_tag_succeeded_idx";--> statement-breakpoint
-- Hand-edited (ADR 0003, decision 10): "origin" is NOT NULL with no default,
-- so every insert must say whether a row is seed or ingested data. Existing
-- venues and films are backfilled as 'seed'. That is only correct if no real
-- data exists yet, so the guard below checks it instead of assuming it: it
-- aborts the whole migration if any ingest run, any non-seed screening or
-- any non-seed venue mapping exists.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "ingest_runs") THEN
    RAISE EXCEPTION 'migration 0002: ingest_runs is not empty, so existing venues and films may be real data';
  END IF;
  IF EXISTS (SELECT 1 FROM "screenings" WHERE "source" <> 'seed') THEN
    RAISE EXCEPTION 'migration 0002: non-seed screenings exist, so existing venues and films may be real data';
  END IF;
  IF EXISTS (SELECT 1 FROM "venue_sources" WHERE "source" <> 'seed') THEN
    RAISE EXCEPTION 'migration 0002: non-seed venue mappings exist, so existing venues may be real data';
  END IF;
END $$;--> statement-breakpoint
ALTER TABLE "films" ADD COLUMN "origin" "row_origin";--> statement-breakpoint
UPDATE "films" SET "origin" = 'seed';--> statement-breakpoint
ALTER TABLE "films" ALTER COLUMN "origin" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "ingest_runs" ADD COLUMN "mode" "ingest_run_mode" DEFAULT 'normal' NOT NULL;--> statement-breakpoint
ALTER TABLE "screenings" ADD COLUMN "occasions" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "venue_sources" ADD COLUMN "last_attempted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "venue_sources" ADD COLUMN "last_processed_release" text;--> statement-breakpoint
ALTER TABLE "venue_sources" ADD COLUMN "last_processed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "venue_sources" ADD COLUMN "last_complete_release" text;--> statement-breakpoint
ALTER TABLE "venue_sources" ADD COLUMN "last_complete_sync_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "venue_sources" ADD COLUMN "last_error" text;--> statement-breakpoint
ALTER TABLE "venues" ADD COLUMN "neighbourhood" text;--> statement-breakpoint
ALTER TABLE "venues" ADD COLUMN "origin" "row_origin";--> statement-breakpoint
UPDATE "venues" SET "origin" = 'seed';--> statement-breakpoint
ALTER TABLE "venues" ALTER COLUMN "origin" SET NOT NULL;