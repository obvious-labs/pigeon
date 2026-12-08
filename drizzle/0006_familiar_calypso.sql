CREATE TABLE IF NOT EXISTS "flock_return_flight_event" (
	"id" text PRIMARY KEY NOT NULL,
	"return_flight_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"event" text NOT NULL,
	"detail" text,
	"actor_user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "flock" ADD COLUMN IF NOT EXISTS "fingerprint" text;--> statement-breakpoint
ALTER TABLE "flock_hunch" ADD COLUMN IF NOT EXISTS "sample_conversation_ids" text[];--> statement-breakpoint
ALTER TABLE "flock_return_flight_note" ADD COLUMN IF NOT EXISTS "failure_reason" text;--> statement-breakpoint
DO $$
BEGIN
	IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'flock_return_flight_event_return_flight_id_flock_return_flight_id_fk') THEN
		ALTER TABLE "flock_return_flight_event" ADD CONSTRAINT "flock_return_flight_event_return_flight_id_flock_return_flight_id_fk" FOREIGN KEY ("return_flight_id") REFERENCES "public"."flock_return_flight"("id") ON DELETE cascade ON UPDATE no action;
	END IF;
END
$$;--> statement-breakpoint
DO $$
BEGIN
	IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'flock_return_flight_event_organization_id_organization_id_fk') THEN
		ALTER TABLE "flock_return_flight_event" ADD CONSTRAINT "flock_return_flight_event_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;
	END IF;
END
$$;--> statement-breakpoint
DO $$
BEGIN
	IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'flock_return_flight_event_actor_user_id_user_id_fk') THEN
		ALTER TABLE "flock_return_flight_event" ADD CONSTRAINT "flock_return_flight_event_actor_user_id_user_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
	END IF;
END
$$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "flock_return_flight_event_rf_idx" ON "flock_return_flight_event" USING btree ("return_flight_id","created_at");