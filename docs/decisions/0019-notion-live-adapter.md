# 0019: The live Notion adapter

**Status:** accepted 2026-12-09 (Ashley Tomblin, build owner, "I want Notion to work")

**Decision:** Connect Notion runs the real OAuth flow wherever the app's credentials are set (`NOTION_OAUTH_CLIENT_ID`, `NOTION_OAUTH_CLIENT_SECRET`): the connect start hands the browser to Notion's authorization page with a signed, workspace-bound state (the GitHub flow's anti-forgery scheme), the callback at `/api/connectors/notion/callback` verifies the state, exchanges the code, counts the pages shared with the integration through Notion's search endpoint (page size capped, cursor pagination walked), and stores the token per workspace. The adapter is read-only — W-55's own words: Pigeon never changes anything in Notion. The card's scope line shows the page count and the last-synced time, stamped at connect and refreshed by sync.

This supersedes the Notion refusals in 0016 and revisits 0008's "no live Notion adapter in v1": the adapter ships in v1 after all, on the owner's Dec 9 reversal.

**Context:** The build owner clicked Connect Notion on production (trypigeon.app) on Dec 9 and, after the 0016 fix, saw the honest refusal — and said "I want Notion to work." The sibling flows (Slack W-53, GitHub W-56) already had the live-OAuth pattern; Notion follows it. The emulated double stays for CI and sandboxes (decision 0008's environment matrix), and `connectNotion` keeps the double there.

**Consequences:** W-55 becomes walkable on deployed main: a real OAuth trip lands on a Connected Notion card showing a page count and a last-synced time. The unconfigured refusal keeps decision 0017's exact words ("Notion is not available in this environment yet.") — a deployed environment without the credentials refuses before anything is exchanged, so a forged direct callback hit is covered too. The adapter's entire outbound surface is the token exchange and the search endpoint; there is no write-capable call anywhere in it, and the regression tests pin that (every outbound request is a search query).

**Revisit when:** Notion's scopes change (the integration's capabilities are configured in the Notion console, not in the authorize URL), or a scheduled Notion sync cadence is wanted beyond the on-connect stamp.
