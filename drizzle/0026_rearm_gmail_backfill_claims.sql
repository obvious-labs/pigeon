-- 0023: re-arm backfill claims stranded by the 2026-12-09 incident.
--
-- The deployed rerun (PR #188) wrote the CLAIM time into
-- `connector.gmail_backfill_ran_at` before listing the window, and its
-- serverless function was hard-killed mid-loop — bypassing the catch that
-- releases the claim. The marker then stood at a real timestamp, every
-- later cycle read it as "the backfill ran", and the unimported rest of
-- the window (org d91ceb17-d8ef-4ca7-a8e1-a4db6f623601: 9 of 39 messages
-- stored, the 30 oldest silently lost) was never retried. The code fix
-- ships the interruption-safe rerun (bounded sequential passes, claim as
-- an in-flight sentinel, release-until-complete, stamp only after a full
-- pass); this migration is the forward-only repair for the stranded rows
-- the old code left behind.
--
-- Clear the marker for exactly the workspaces the rerun owns: a gmail
-- connector whose organization saved a backfillable past-mail choice and
-- finished setup. Workspaces whose window already imported completely
-- re-run as a dedup no-op (the intake-identity index replays every
-- stored id); stranded ones resume under the new bounded logic. No
-- manual production changes — production heals through the deploy.
UPDATE "connector" AS "c"
SET "gmail_backfill_ran_at" = NULL
FROM "organization" AS "o"
WHERE "c"."organization_id" = "o"."id"
  AND "c"."kind" = 'gmail'
  AND "o"."setup_past_mail_choices" IN ('last_7_days', 'last_30_days')
  AND "o"."setup_finished_at" IS NOT NULL;
