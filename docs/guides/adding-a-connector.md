# Adding a connector

A connector links a workspace to an outside tool, like Gmail, Slack, Stripe,
Notion, GitHub, or the chat widget. This guide walks through adding one,
following the pattern every existing connector uses. Notion is the smallest
complete example: read `src/integrations/notion/` alongside this page.

Read [Architecture](../architecture.md) first if you haven't. The short
version: **the provider's API is called only from `src/integrations/<provider>/`,
and every adapter has an emulated double so tests and local dev never touch the
real service.**

![Connectors architecture in three tiers: external services on the left, Pigeon's ingress, OAuth callbacks and adapter layer in the middle, and the core that uses them on the right.](../../public/docs-diagrams/connectors-architecture.svg)
Where a connector sits: the adapter layer in the middle is the part you write.

## You may not need to build it yourself

The easiest path can be to ask instead of build. [Open an issue in the Pigeon
repository](https://github.com/obvious-labs/pigeon/issues/new) describing
the connector: what it should read and write, and how a workspace connects to
it. Obvious’ code factory ([obvious.ai](https://www.obvious.ai)) picks the
issue up and auto-builds the connector, usually within a couple of hours. An
admin reviews the result and approves it to main; pull the latest and the
connector appears on your Connectors page. Not sure what to ask for, or want
to talk it through first? [Join the Pigeon Slack
community](https://join.slack.com/t/pigeon-sev1138/shared_invite/zt-4hqsuck2e-ghvdCD5bSdgm6JJaKeuT~A)
and start there.

Everything below stays the path for anyone who wants to build a connector by
hand.

## Before you write code

Open an issue describing the connector:

- **What it reads and what it writes.** Narrow is better. Notion is read-only,
  and its type has no write method at all. Stripe refunds require a named
  person to approve and are capped.
- **How a workspace connects** (OAuth, an API key, an app install).
- **What Ami does with it**, if anything (lookups while drafting, sends, intake).
- **What the Connectors page shows** on the card, connected and disconnected,
  and on failure. Copy is part of the product: match the existing cards' tone.

## The pieces

The path every connector call takes, from the outside in:

1. The provider's service sits outside Pigeon: Gmail (a workspace's replies
   go out through its own connected Gmail account), Slack, the chat widget,
   Stripe and Notion for context, and GitHub for issue tracking. Sentry and
   Linear are not built yet.
2. Everything crosses one ingress at the edge: signed OAuth callbacks,
   HMAC-verified webhooks, the daily Gmail sync (plus Sync now, on demand),
   and the chat widget's origin allow-list.
3. Below the edge, the adapter layer in `src/integrations/<provider>/` holds
   the per-workspace token and runs under the environment mode guard
   (`emulated`, `development`, `production`).
4. Core consumes the adapter: the inbox and Ami, and the flocks and Return
   flight flows that use it.


For a provider called `acme`:

| File                                         | What goes in it                                                       |
| -------------------------------------------- | --------------------------------------------------------------------- |
| `src/integrations/acme/types.ts`             | The connector interface, in Pigeon's words. No SDK types leak out.    |
| `src/emulated/acme-double.ts` (+ `.test.ts`) | A scripted double implementing that interface, with fault switches    |
| `src/integrations/acme/real.ts` (+ `.test.ts`) | The real implementation over the provider's API                     |
| `src/integrations/acme/index.ts`             | `createAcmeConnector(mode, …)`: picks the double or the real adapter  |
| `src/core/shared/enums.ts`                   | Add `'acme'` to `CONNECTOR_KINDS`                                     |
| `src/core/connectors/`                       | Connect and disconnect flows, card copy and view model                |
| `src/app/api/connectors/acme/callback/route.ts` | The OAuth callback, if there is one. A thin edge.                  |
| `src/env.ts` and `.env.example`              | The provider's credentials, all optional                              |

### 1. Define the interface

Write the interface as what Pigeon needs, not what the API offers:

```ts
// src/integrations/acme/types.ts
export interface AcmeConnector {
  getAccountSnapshot(): Promise<{ projectCount: number; lastSyncedAt: string }>;
  findTicket(ref: string): Promise<AcmeTicket | null>;
}
```

If the connector must never write, make that impossible in the type rather
than promising it in a comment.

### 2. Write the double first

The double is what every test and every local run uses, so build it before the
real adapter. Use the shared fault gate so tests can make it fail:

```ts
// src/emulated/acme-double.ts
import { createFaultGate, type FaultSwitches } from './fault-gate';

export function createAcmeDouble(script: { tickets?: AcmeTicket[] } = {}) {
  const { gate, switches } = createFaultGate('Acme');
  return {
    switches, // failWith(kind), respondAfter(ms), revoke(), reset()
    async getAccountSnapshot() {
      await gate();
      return { projectCount: 3, lastSyncedAt: '2026-12-08T09:00:00Z' };
    },
    async findTicket(ref: string) {
      await gate();
      return script.tickets?.find((t) => t.ref === ref) ?? null;
    },
  } satisfies AcmeConnector & { switches: FaultSwitches };
}
```

Add a recipe section for it to `src/emulated/README.md`.

### 3. Write the real adapter

- Wrap every outbound call in `fetchWithDeadline` or `raceDeadline` from
  `src/integrations/deadline.ts`. No external await goes without a deadline.
- Accept a `fetchImpl` option so the tests can run offline against canned
  responses.
- Map provider errors to `AdapterFaultError` kinds (`refused`, `revoked`,
  `down`) so the Connectors page can say the right thing.

### 4. Dispatch on mode

```ts
// src/integrations/acme/index.ts
export function createAcmeConnector(
  mode: AdapterMode,
  emulated?: AcmeConnector,
  options?: { accessToken?: string; fetchImpl?: typeof fetch },
): AcmeConnector {
  if (mode === 'emulated') return emulated ?? createAcmeDouble();
  if (!options?.accessToken) {
    throw new CredentialModeError('Connect Acme again to record a token.');
  }
  return createRealAcmeConnector({ ...options, accessToken: options.accessToken });
}
```

Core code calls `createAcmeConnector(resolveAdapterMode(env), …)` and never
imports the double. Lint enforces this.

### 5. Add the credentials

In `src/env.ts`, add the provider's variables as **optional**. The build and CI
must work with none of them set. When a deployed environment lacks them, the
connect flow refuses with an explanation rather than pretending to connect. Add each variable to `.env.example` with a
comment saying where to get it and what breaks without it.

### 6. Connect and disconnect

- Add the kind to `CONNECTOR_KINDS`. The `connector` table stores `kind` as
  text typed over that tuple, so no migration is needed for the kind itself.
  If you need new columns, follow the migration rules in
  [CONTRIBUTING.md](../../CONTRIBUTING.md#database-changes).
- Add the flows in `src/core/connectors/connect.ts` and the card copy in
  `copy.ts`.
- **OAuth:** round-trip a signed, expiring state with `buildSignedState` and
  `verifySignedState` (`src/integrations/signed-state.ts`). The callback route
  resolves the workspace with `requireWorkspaceContext()`, calls one core
  function, and redirects back to `/connectors`.
- **Webhooks** from the provider: verify the signature first
  (`verifyTimestampedHmac` in `src/integrations/signatures.ts`), then apply the
  change in one transaction with the event record.

### 7. Use it

Where the connector feeds Ami (lookups, sends), add it to
`src/core/ami/connectors.ts`, which builds the live connectors for the answer
and send paths. Where it feeds intake, file messages through the shared intake
in `src/core/intake/` so sorting, flocks, and counts behave like every other
channel.

## Testing checklist

- [ ] Unit tests for the double and the real adapter (offline, `fetchImpl`)
- [ ] `.db.test.ts` for connect, disconnect, and reconnect, using
      `testDb()` and the factories
- [ ] Each fault (`refused`, `revoked`, `down`) shows the right state on the card
- [ ] A missing credential on a deployed environment refuses honestly
- [ ] Tenancy: one workspace's connection is never visible to another
- [ ] `pnpm check` passes
- [ ] Walked end to end on a preview deployment with development keys

## Updating the seed

If the Bird Seed demo should show the new connector as connected, add it in
`src/db/seed/`. Note that the acceptance criteria pin some counts (for example
"Connectors 6 of 6"), so a new connector changes what the criteria expect.
Raise that in your issue.
