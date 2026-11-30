CREATE TYPE "public"."ingest_run_status" AS ENUM('running', 'succeeded', 'failed');--> statement-breakpoint
CREATE TABLE "films" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "films_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"slug" text NOT NULL,
	"tmdb_id" integer,
	"title" text NOT NULL,
	"release_year" smallint,
	"runtime_minutes" smallint,
	"certificate" text,
	"overview" text,
	"poster_path" text,
	"tmdb_fetched_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "films_slug_unique" UNIQUE("slug"),
	CONSTRAINT "films_tmdb_id_unique" UNIQUE("tmdb_id")
);
--> statement-breakpoint
CREATE TABLE "ingest_runs" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "ingest_runs_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"source" text NOT NULL,
	"release_tag" text,
	"status" "ingest_run_status" DEFAULT 'running' NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"stats" jsonb,
	"error" text
);
--> statement-breakpoint
CREATE TABLE "screenings" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "screenings_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"venue_id" integer NOT NULL,
	"film_id" integer NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"screen" text,
	"booking_url" text,
	"sold_out" boolean DEFAULT false NOT NULL,
	"subtitled" boolean DEFAULT false NOT NULL,
	"audio_described" boolean DEFAULT false NOT NULL,
	"hard_of_hearing" boolean DEFAULT false NOT NULL,
	"relaxed" boolean DEFAULT false NOT NULL,
	"baby_friendly" boolean DEFAULT false NOT NULL,
	"formats" text[] DEFAULT '{}'::text[] NOT NULL,
	"notes" text,
	"source" text NOT NULL,
	"source_ref" text NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "screenings_source_source_ref_unique" UNIQUE("source","source_ref")
);
--> statement-breakpoint
CREATE TABLE "venue_sources" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "venue_sources_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"venue_id" integer NOT NULL,
	"source" text NOT NULL,
	"source_ref" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "venue_sources_source_source_ref_unique" UNIQUE("source","source_ref"),
	CONSTRAINT "venue_sources_venue_id_source_unique" UNIQUE("venue_id","source")
);
--> statement-breakpoint
CREATE TABLE "venues" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "venues_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"chain" text,
	"address" text NOT NULL,
	"latitude" double precision,
	"longitude" double precision,
	"website_url" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "venues_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "screenings" ADD CONSTRAINT "screenings_venue_id_venues_id_fk" FOREIGN KEY ("venue_id") REFERENCES "public"."venues"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "screenings" ADD CONSTRAINT "screenings_film_id_films_id_fk" FOREIGN KEY ("film_id") REFERENCES "public"."films"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "venue_sources" ADD CONSTRAINT "venue_sources_venue_id_venues_id_fk" FOREIGN KEY ("venue_id") REFERENCES "public"."venues"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ingest_runs_source_release_tag_succeeded_idx" ON "ingest_runs" USING btree ("source","release_tag") WHERE "ingest_runs"."status" = 'succeeded';--> statement-breakpoint
CREATE INDEX "screenings_starts_at_idx" ON "screenings" USING btree ("starts_at");--> statement-breakpoint
CREATE INDEX "screenings_venue_id_starts_at_idx" ON "screenings" USING btree ("venue_id","starts_at");--> statement-breakpoint
CREATE INDEX "screenings_film_id_starts_at_idx" ON "screenings" USING btree ("film_id","starts_at");