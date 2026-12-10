# 0002: Database
**Status:** accepted 2026-12-08 (the build owner, via decision cards)
**Decision:** We will use Postgres on Neon through the Vercel Marketplace, with Drizzle ORM and drizzle-kit SQL migrations. Every preview deployment forks the database; tests run on PGlite in process.
**Context:** Workspaces, conversations, pigeonholes, flocks, the append-only activity log (W-42) and seat/conversation limits (track 9) are relational with invariants; document stores fit poorly. Neon branches give each checker and preview a fresh schema in seconds.
**Consequences:** Migrations run on deploy (see 0001); additive-first, destructive changes in separate PRs.
**Confirmation:** `drizzle-kit check` in CI; a CI test applies all migrations to PGlite and runs the domain tests.
**Revisit when:** PGlite cannot express a needed behavior; step up gradually, never straight to hosted DB in CI.
