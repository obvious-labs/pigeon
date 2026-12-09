# 0016: Connector connect flows must never fake a connection on a deployed environment

**Status:** accepted 2026-12-09 (Ashley Tomblin (build owner), OD-8, blueprint art_YCvWB7N2)
**Decision:** A connect flow running where `APP_ENV` is `preview` or `production` refuses honestly, with user-facing copy, whenever the live path for its provider is unavailable. It never lets an emulated double stand in for a real connection there, and it writes no connected row. Sandboxes and CI keep the emulated doubles unchanged (decision 0008's environment matrix).

**The audit (od8-3):** every connect action and its production verdict, as of this record.

| Connect action | Production verdict | Why |
| --- | --- | --- |
| `connectGmailAction` | Refuses when unconfigured | Mode-dispatched via `resolveAdapterMode`; the real adapter needs the consent token the OAuth callback stored. No double exists to fall back to. |
| `connectSlackAction` | Refuses when unconfigured (this record) | Before OD-8 both gates keyed off `SLACK_CLIENT_ID` being unset: `startSlackConnect` returned `mode: 'emulated'` and `completeSlackConnect` answered the exchange with the double's `xoxb-emulated` token. Now both refuse on a deployed environment (`startSlackConnect` at the start, `completeSlackConnect` before any exchange, so a forged direct callback is covered too). |
| `connectStripeAction` | Refuses when unconfigured | Mode-dispatched; the adapter refuses live and unrestricted keys before anything is recorded. |
| `connectNotionAction` | Refuses when unconfigured (superseded by 0019: with credentials set, the live read-only OAuth flow runs — see docs/decisions/0019-notion-live-adapter.md) | Before OD-8 `connectNotion` hard-coded the emulated double in every environment. No live Notion adapter exists in v1 (decision 0008), so deployed environments refuse outright; building the adapter is out of scope. |
| `connectGithubAction` | Refuses when unconfigured | Requires the App credentials, a signed workspace-bound state, and the user-authorization ownership proof before minting a token. |
| `connectChatWidgetAction` | Connects unconditionally (exempt) | No third party is involved: the flow mints Pigeon's own snippet key for the workspace's own widget. There is no external connection to fake and no credential to fabricate. |

**Context:** The build owner clicked Connect Notion on production (trypigeon.app) and saw Connected without any OAuth. Slack faked the same way through two independent gates that both keyed off `SLACK_CLIENT_ID` being unset. The research findings (artifact `art_XTaqePyq`) file-cite every claim.
**Drivers:** od8-1, od8-2, od8-3, od8-6, od8-8; decision 0008's `assertNotEmulatedOnDeployed` precedent (the guard ran for mailbox reads; Notion and the Slack connect flow bypassed it).
**Confirmation:** The refusal tests in `src/core/connectors/notion-connect.db.test.ts` and the "deployed-env refusal gate" block of `src/core/connectors/slack-connect.db.test.ts` (both deploy targets, no row written, no exchange attempted, deployed-with-credentials path untouched). The words themselves are pinned in decision 0017.
**Consequences:** A deployed environment without Slack credentials shows an honest refusal instead of a fake Connected state; after OD8-vercel-creds sets them, production connects for real. Notion stays unconnectable on deployed environments until its connection package ships. The `connectNotion` signature now takes the environment, like its sibling flows.
**Revisit when:** A live Notion adapter ships (then `connectNotion` resolves the adapter from `resolveAdapterMode` like Stripe's), or a new connect flow is added (then it belongs in the audit table above).
