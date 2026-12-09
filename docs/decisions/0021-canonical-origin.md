# 0021: One canonical production origin, with www redirected at the edge

**Status:** accepted 2026-12-09 (Ashley Tomblin, build owner, via the OD-9 decision cards)

**Decision:** Production serves exactly one canonical origin, `https://trypigeon.app`. Every `www.trypigeon.app` visit is redirected to the apex at the edge — a `redirects` rule in the committed `vercel.json`, rendered from `scripts/vercel/config.ts` by `pnpm vercel:sync` — and Better Auth's `PRODUCTION_ORIGINS` trusts the apex alone (`src/auth/index.ts`). Sessions live 7 days with a 24-hour sliding `updateAge` and no cookie cache (the session is read from the database on every request, so revocation is immediate); the values are pinned explicitly in `createAuth` so a Better Auth default change can never move them silently.

**Context:** S-6 found production trusting both `trypigeon.app` and `www.trypigeon.app`. A person could sign in on www, send the OAuth state cookie from www, and have the callback land on the apex — or the reverse — failing the origin check mid-flow. Narrowing the trust list alone would strand a www visitor on an "Invalid origin" error, so the code change rides with the edge redirect: the www host becomes unreachable in production and the single-origin invariant holds by construction. The session values came from the owner's OD-9 decision cards (7-day / 24h / no cookieCache).

**Consequences:** `trustedOriginsFor` returns one production origin plus the deploy's derived `appUrl`. The `VercelConfig` interface in `scripts/vercel/config.ts` grows a `redirects` field; `pnpm vercel:sync` renders it and `pnpm vercel:doctor` checks the manifest half of the drift. A www visitor lands on the apex before any app code runs, so the OAuth state cookie and callback always share a host. Sessions hold for a week of active use and die 7 days after the last use; a revoked session cannot outlive its next request.

**Revisit when:** A second trusted origin is wanted again (restore the edge redirect's counterpart deliberately), or the product wants longer-lived sessions than the owner confirmed for v1.
