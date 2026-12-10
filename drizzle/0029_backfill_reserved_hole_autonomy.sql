-- Backfill the reserved built-ins' stored autonomy (the Dec 10 production
-- finding on #247): workspaces that signed up before the server guard
-- stored Draft only on Needs a human and Shooed, and every gate that read
-- the stored level let them render and draft as ordinary holes. The fix
-- decides reservedness from the hole's identity (its slug), and this
-- migration converges the stored state on it: Needs a human carries Never
-- Ami, Shooed carries No reply — the product's word that Ami never drafts
-- or sends there (W-48, A-11). Migration 0019 already healed these rows'
-- name keys to the hyphenated form, so the slugs below are the stored
-- shape. Idempotent: on a backfilled database no row matches.
UPDATE "pigeonhole"
SET "autonomy" = 'never'
WHERE "name_key" = 'needs-a-human'
  AND "autonomy" <> 'never';

--> statement-breakpoint

UPDATE "pigeonhole"
SET "autonomy" = 'no_reply'
WHERE "name_key" = 'shooed'
  AND "autonomy" <> 'no_reply';
