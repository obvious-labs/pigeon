-- The pre-rebase 0012_orange_slayback migration (never merged) already added
-- these columns to the shared preview database; the guards keep re-applying
-- idempotent there and change nothing on fresh databases.
ALTER TABLE "customer" ADD COLUMN IF NOT EXISTS "last_rating" text;--> statement-breakpoint
ALTER TABLE "customer" ADD COLUMN IF NOT EXISTS "connected_accounts" jsonb DEFAULT '[]'::jsonb NOT NULL;