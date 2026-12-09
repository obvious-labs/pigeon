-- Idempotent on purpose: this migration's columns were first deployed to the
-- shared preview/production database under an earlier branch head's file name
-- (0007_illegal_roulette), so a plain re-run of the statements fails with
-- "column already exists" there while still being needed on fresh databases.
ALTER TABLE "connector" ADD COLUMN IF NOT EXISTS "starter_prompts" text[];--> statement-breakpoint
ALTER TABLE "connector" ADD COLUMN IF NOT EXISTS "connected_by_id" text;--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'connector_connected_by_id_user_id_fk'
  ) THEN
    ALTER TABLE "connector" ADD CONSTRAINT "connector_connected_by_id_user_id_fk" FOREIGN KEY ("connected_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
  END IF;
END $$;
