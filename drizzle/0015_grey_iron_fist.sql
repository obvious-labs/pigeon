-- Audit finding 4 (2026-12-09, expand phase): inbound mail routes by
-- support_address with LIMIT 1, so two workspaces must never hold the same
-- address. Nothing else changes shape in this release — the column and every
-- existing row stay; only duplicates are resolved, then the unique index
-- lands. (Contract phase, if ever needed, is a later PR.)

-- Step 1 of 2 — deduplicate. For each lower-cased address held by more than
-- one workspace, keep exactly one row and NULL the losers' support_address:
--   1. the workspace whose Gmail connector is actually connected — it is
--      live-routing that address's mail today;
--   2. else the oldest workspace, with id as a deterministic tie-breaker.
WITH ranked AS (
  SELECT o.id,
         ROW_NUMBER() OVER (
           PARTITION BY lower(o.support_address)
           ORDER BY (EXISTS (
                      SELECT 1 FROM connector c
                      WHERE c.organization_id = o.id AND c.kind = 'gmail' AND c.state = 'connected'
                    )) DESC,
                  o.created_at ASC,
                  o.id ASC
         ) AS keep_rank
  FROM organization o
  WHERE o.support_address IS NOT NULL
    AND lower(o.support_address) IN (
      SELECT lower(support_address) FROM organization
      WHERE support_address IS NOT NULL
      GROUP BY lower(support_address)
      HAVING count(*) > 1
    )
),
losers AS (
  SELECT id FROM ranked WHERE keep_rank > 1
)
UPDATE organization o
SET support_address = NULL
FROM losers l
WHERE o.id = l.id;

--> statement-breakpoint


CREATE UNIQUE INDEX "organization_support_address_lower_unique" ON "organization" USING btree (lower("support_address"));