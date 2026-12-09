-- Heal the built-in pigeonholes' name keys: `ensureWorkspaceForUser` wrote
-- the raw snake_case key ('needs_a_human') while every reader — the widget
-- handoff's 'needs-a-human' (C-8), Ami settings' 'how-to', the sidebar slugs
-- — addresses the built-ins by the hyphenated form the workspace seed writes
-- (T7, 2026-12-09). Rename the four built-ins that carry underscores,
-- skipping a workspace that already holds a row at the hyphenated key (the
-- per-workspace unique index `pigeonhole_org_name_key_unique` would reject
-- the rename otherwise). Idempotent: on a healed database no row matches.
UPDATE "pigeonhole" AS "target"
SET "name_key" = replace("target"."name_key", '_', '-')
WHERE "target"."name_key" IN ('how_to', 'feature_request', 'needs_a_human', 'kind_words')
  AND NOT EXISTS (
    SELECT 1 FROM "pigeonhole" AS "other"
    WHERE "other"."organization_id" = "target"."organization_id"
      AND "other"."name_key" = replace("target"."name_key", '_', '-')
  );
