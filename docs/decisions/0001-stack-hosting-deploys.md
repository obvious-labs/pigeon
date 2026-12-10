# 0001: Stack, hosting and deploys
**Status:** accepted 2026-12-08 (the build owner, via decision cards)
**Decision:** We will build Pigeon v1 as a Next.js app (TypeScript strict, App Router, React Server Components) deployed on Vercel. Every pull request gets a preview deployment. Deploy parity is a gate, proved by the infrastructure bootstrap package on its first deploy: the product deploys from an empty database with migrations run by the deploy, needs no secrets at build time, and builds every route. `vercel.ts` in the repo plus `pnpm vercel:doctor` detect settings drift.
**Context:** Greenfield repo, no existing tooling. The workspace already holds a live Vercel token (verified 2026-12-08: authenticates as the build owner, lists projects). Vercel provides per-PR previews, cron and its AI gateway built in.
**Consequences:** One platform covers hosting, database integration, AI routing and schedules; no new accounts. Lock-in to Vercel is accepted.
**Confirmation:** CI must pass `pnpm build` for every route; the bootstrap PR proves an empty-database deploy and a sub-2-minute PR check.
**Revisit when:** A product need exceeds Vercel's limits (long-running processes, egress costs).
