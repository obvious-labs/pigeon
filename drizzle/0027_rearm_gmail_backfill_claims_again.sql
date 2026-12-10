-- 0027: re-arm backfill claims re-stranded after the 0026 re-arm.
--
-- The 0026 re-arm was applied to production by PR #214's preview build
-- (the same preview-applies-to-prod migrate mechanism that produced the
-- 0022 ghost) while the OLD code was still the deployed production
-- version. The old code's next eligible sweep re-claimed the window,
-- imported its next 10 messages, and was hard-killed mid-loop again —
-- leaving the marker at a real timestamp. PR #214's safe code then
-- deployed, but its build skipped 0026 (timestamp already journaled),
-- and its gate reads a real timestamp as a terminal completion stamp:
-- the remaining window messages are frozen until the marker is cleared.
--
-- Same scoped repair as 0026, one migration later: clear the marker for
-- exactly the workspaces the rerun owns — a gmail connector whose
-- organization saved a backfillable past-mail choice and finished setup.
-- Under the now-deployed interruption-safe code, re-running a window
-- that already imported completely is a dedup no-op (the intake-identity
-- index replays every stored id), while a stranded one resumes across
-- cron cycles. An early re-arm by another preview build is now harmless:
-- the bounded pass either resumes or stamps only after a full pass. No
-- manual production changes — production heals through the deploy.
UPDATE "connector" AS "c"
SET "gmail_backfill_ran_at" = NULL
FROM "organization" AS "o"
WHERE "c"."organization_id" = "o"."id"
  AND "c"."kind" = 'gmail'
  AND "o"."setup_past_mail_choices" IN ('last_7_days', 'last_30_days')
  AND "o"."setup_finished_at" IS NOT NULL;
