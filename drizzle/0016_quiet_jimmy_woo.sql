-- Idempotent: production applied this ALTER while the migration sat at
-- pre-rebase numbering (PR #118's 0015), so the journal has no 0016 entry and
-- every fresh migrate run re-runs it. IF NOT EXISTS lets the re-run no-op.
ALTER TABLE "connector" ADD COLUMN IF NOT EXISTS "access_token_expires_at" timestamp with time zone;