-- The gmail OAuth access-token expiry (W-71, "refresh the consent access
-- token instead of dying in an hour"). IF NOT EXISTS because this migration
-- was first deployed with a journal stamp that was later changed, which makes
-- the timestamp-based migrator re-run it on the shared production database
-- where the column already exists; the re-run must be a no-op, not a deploy
-- failure. The resulting schema is identical either way.
ALTER TABLE "connector" ADD COLUMN IF NOT EXISTS "access_token_expires_at" timestamp with time zone;