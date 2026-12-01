CREATE TYPE "public"."film_kind" AS ENUM('film', 'programme');--> statement-breakpoint
-- Hand-edited (ADR 0003, decision 6): "identity_key" is NOT NULL, so
-- existing films are backfilled first. Only seed films can exist before
-- ingestion is built; the guard checks that instead of assuming it. The seed
-- also sets the key itself (using src/domain/film-keys.ts) on every run.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "films" WHERE "origin" <> 'seed') THEN
    RAISE EXCEPTION 'migration 0003: non-seed films exist; backfill their identity keys deliberately instead';
  END IF;
END $$;--> statement-breakpoint
ALTER TABLE "films" ADD COLUMN "identity_key" text;--> statement-breakpoint
UPDATE "films" SET "identity_key" = CASE
  WHEN "tmdb_id" IS NOT NULL THEN 'tmdb:' || "tmdb_id"
  ELSE 'title:' || trim(regexp_replace(lower("title"), '[^[:alnum:]]+', ' ', 'g'))
    || coalesce('/' || "runtime_minutes" || 'm', '')
END;--> statement-breakpoint
ALTER TABLE "films" ALTER COLUMN "identity_key" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "films" ADD COLUMN "kind" "film_kind" DEFAULT 'film' NOT NULL;--> statement-breakpoint
ALTER TABLE "films" ADD COLUMN "component_tmdb_ids" integer[];--> statement-breakpoint
ALTER TABLE "films" ADD CONSTRAINT "films_identity_key_unique" UNIQUE("identity_key");