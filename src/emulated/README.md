# Emulated adapters: Ami and the six connectors

Scripted doubles for the Ami model and every connector — the adapters that run
in emulated mode (`src/emulated/`). Used by unit tests and
by anything that runs in emulated mode (CI, sandboxes, local dev). No double
holds a credential; no test talks to a real service. Modes are decided in
`src/integrations/modes.ts` (decision 0008): emulated in CI and sandboxes,
development on previews, production on production deploys.

Every double shares one fault-gate (`fault-gate.ts`) with four switches:

| Switch                     | Effect                                                                    |
| -------------------------- | ------------------------------------------------------------------------- |
| `failWith(kind, message?)` | The next calls reject with `AdapterFaultError` until `reset()`            |
| `respondAfter(ms)`         | Calls resolve after a delay (slow-model / slow-provider tests)            |
| `revoke()`                 | Models a revoked connection (W-59): calls reject with the `revoked` fault |
| `reset()`                  | Clears every switch                                                       |

## The shared fault switches (the dev fault route)

Besides the per-double switches above, process-wide faults arm through the
dev-only route (`src/app/api/dev/fault/route.ts`, sandbox venues with
`ALLOW_FAULT_SWITCHES=1` and preview deployments with
`ALLOW_PREVIEW_FAULT_SWITCHES=1` — it 404s on production):

| Body                                                                   | Effect                                                                                                                                               |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `{"connector":"stripe","kind":"revoked"}`                              | The next Stripe connect flow fails with the fault and marks the card Needs-attention (W-59)                                                          |
| `{"kind":"down"}`                                                      | The next gated email send fails (K-11)                                                                                                               |
| `{"target":"ami","kind":"down"}`                                       | Every gated Ami model call fails — the model is down (W-33, W-37)                                                                                    |
| `{"target":"credential","connector":"stripe","organizationId":"<id>"}` | Corrupts that workspace's stored Stripe credential; the real decryption-failure path marks the card Needs-attention. Recovery: reconnect on the card |
| `{"reset":true}`                                                       | Clears the switches (a corrupted credential is recovered by reconnecting, not by reset)                                                              |

The checker's W-59 walk (arm the fault, disconnect the card, reconnect into the
fault) is preserved in the archived build notes (git tag
`archive/design-extraction`). The armed state
is stored on `globalThis`, not module scope: Next.js bundles each server entry
separately, so a module-level variable would be a different state per bundle
and a fault armed through the route would never reach the connect flows.

## Recipe per double

### Ami model — `createAmiDouble()` (`ami-double.ts`)

1. Create it: `const ami = createAmiDouble({ sorting: { pigeonholeId: 'billing', confidence: 61 } })`.
2. `sort()` returns the configured pigeonhole and confidence — use confidences
   59/60 to test the drafting threshold (W-30). `draft()` returns the configured
   `draftText` (default: a neutral starting point). `lookup({ provider, query })`
   returns only the facts you configured for that provider.
3. `setSorting` / `setDraftText` change the script mid-test; confidences must be
   whole numbers from 0 to 100.
4. Failure mode: `ami.switches.failWith('down')` — the model is down (W-33, W-37). Across
   requests (a checker walk), arm the shared fault instead: `POST /api/dev/fault
{"target":"ami","kind":"down"}` — see the route table above; the full W-37 walk
   is in the archived build notes (git tag `archive/design-extraction`).

### Gmail — `createGmailDouble()` (`gmail-double.ts`)

1. Create it: `const gmail = createGmailDouble()`. The support address is
   `support@birdseed.example` (W-52 scope: one address).
2. `fetchMessages()` serves the scripted inbox. `sendReply(threadId, text)`
   answers `ok: true` and pushes to `gmail.outbox`; an unknown thread is
   `ok: false` with nothing in the outbox.
3. Failure switches: `failWith('refused')` — Gmail refuses the send, the draft
   comes back and nothing shows as sent (W-31); `revoke()` — the connection was
   revoked (W-59).

### Slack — `createSlackDouble()` (`slack-double.ts`)

1. Create it: `const slack = createSlackDouble({ messages: [...] })`; messages
   carry a `channelId`. Connect reports the two shared channels.
2. `fetchSharedChannelMessages(channelId)` returns only that channel's messages;
   `postReply(threadId, text)` pushes to `slack.outbox`.
3. Decline: `slack.setConnected(false)` models the person declining on the Slack
   page (W-53) — connecting returns `ok: false` ("nothing was read") and reads
   and writes reject. Failure switches: `failWith`, `revoke`.

### Stripe — `createStripeDouble()` (`stripe-double.ts`)

1. Create it: `const stripe = createStripeDouble({ customers: [fixture] })`.
   It always starts on a test account (`sk_test_birdseed`) and refuses a live
   key at construction.
2. `connect(key)` accepts `sk_test_*`/`pk_test_*` keys only; a live key gets the
   W-54 refusal ("Connect a test account"). `getCustomerSnapshot(customerId)`
   returns the fixture or `null`. `createRefund` requires `approvedBy` (a
   person, never Ami — W-29) and caps at `$200` (`STRIPE_REFUND_CAP_USD`).
3. Inspect `stripe.refunds` for accepted refunds. Test mode only, ever (W-54).
4. Failure switches: `failWith('refused')`, `revoke()`.

### Notion — `createNotionDouble()` (`notion-double.ts`)

1. Create it: `const notion = createNotionDouble({ pages: [...], lastSyncedAt })`.
2. `getWorkspaceSnapshot()` returns the page count and last sync; `searchPages(query)`
   matches titles. Read-only (W-55) — there is no write method.
3. Failure switches: `failWith('refused')`, `revoke()`.

### GitHub — `createGithubDouble()` (`github-double.ts`)

1. Create it: `const github = createGithubDouble({ repos: [fixture] })`; the
   default fixture links `birdseed/app` with issue #212 and PR #219.
2. `getIssue(repo, n)` returns `ok: true` with the issue or `ok: false` with the
   K-6 copy ("No issue has that number…"). Only linked repos are served (W-56).
3. `commentOnIssue` is the only write; read `github.comments` to assert on it.
   `getPullRequest` reads PRs.
4. Failure switches: `failWith('refused')`, `revoke()`.

### Chat widget — `createChatWidgetDouble()` (`chatwidget-double.ts`)

1. Create it: `const widget = createChatWidgetDouble()`.
2. `checkSite(siteId, key)` allows a site on the allow-list with a key (C-10);
   a request with no key gets "This chat is not set up"; a site not on the
   list gets "Chat is not available on this site". `allowSite` / `disallowSite`
   edit the list mid-test.
3. Failure switches: `failWith('refused')`, `revoke()`.

## Using the doubles through the adapters

Factories in `src/integrations/` accept a double for emulated mode, so callers
never import from here directly:

```ts
import { createGmailConnector } from '@/integrations/gmail';
import { createGmailDouble } from '@/emulated/gmail-double';

const gmail = createGmailConnector('emulated', createGmailDouble());
```

`assertCredentialsForMode` (in `src/integrations/credentials.ts`) is the adapter
guard that keeps live credentials outside production and test credentials out of
production; `src/env.ts` is the startup guard for the environment as a whole.
