-- The handoff columns (W-38's suggested teammate and loop-in actor).
-- Guarded like main's 0008_tricky_raza: a branch preview already applied
-- these columns to the shared Neon database under an older migration
-- number, and the migrator re-runs entries stamped with a newer `when`
-- without inspecting the live schema, so a bare ADD COLUMN fails the
-- deploy with "column already exists". Fresh databases take both branches
-- of the guard; already-migrated ones no-op.
ALTER TABLE "conversation_loop_in" ADD COLUMN IF NOT EXISTS "looped_in_by_id" text;--> statement-breakpoint
ALTER TABLE "handoff" ADD COLUMN IF NOT EXISTS "suggested_user_id" text;--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'conversation_loop_in_looped_in_by_id_user_id_fk') THEN
    ALTER TABLE "conversation_loop_in" ADD CONSTRAINT "conversation_loop_in_looped_in_by_id_user_id_fk" FOREIGN KEY ("looped_in_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
  END IF;
END $$;--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'handoff_suggested_user_id_user_id_fk') THEN
    ALTER TABLE "handoff" ADD CONSTRAINT "handoff_suggested_user_id_user_id_fk" FOREIGN KEY ("suggested_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
  END IF;
END $$;
