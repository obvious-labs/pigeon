-- Idempotent: the pre-rebase deploy already applied this column to the shared
-- database under the old 0011 tag, so the renumbered migration must tolerate it.
ALTER TABLE "message" ADD COLUMN IF NOT EXISTS "external_channel_id" text;