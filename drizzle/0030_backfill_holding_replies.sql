-- 0030: backfill `message.is_holding_reply` for the holding lines that
-- predate the flag (PR #249's 0028 added the column DEFAULT false, so
-- every legacy holding reply still read as a normal Ami send — the queue
-- showed the green "Sent by Ami" chip next to the solid "Ami stepped
-- back" chip instead of one stepped-back chip).
--
-- The honest join is the one the codebase already established (W-8, in
-- the answered-alone stat): Ami's holding reply pairs with the
-- conversation's handoff note, whose `holding_reply_body` carries the
-- reply's exact words — the seed and the pipeline both pair the bodies
-- exactly, and the note and the reply are written in one transaction, so
-- the body is the join the timestamps cannot fake.
--
-- Idempotent: on a backfilled database no row matches, and a rerun after
-- a partial apply (the statement runs in the migrator's transaction)
-- flags exactly the rows still missed.
UPDATE "message" AS "m"
SET "is_holding_reply" = true
WHERE "m"."direction" = 'outgoing'
  AND "m"."sent_by_type" = 'ami'
  AND NOT "m"."is_holding_reply"
  AND EXISTS (
    SELECT 1 FROM "handoff" AS "h"
    WHERE "h"."conversation_id" = "m"."conversation_id"
      AND "h"."holding_reply_body" = "m"."body"
  );
