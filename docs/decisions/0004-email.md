# 0004: Email sending
**Status:** superseded 2026-12-10 by 0025 (inbound email; the webhook route, intake adapters, sender script and `EMAIL_INTAKE_WEBHOOK_SECRET` are deleted) — outbound sending through Resend remains, as the fallback when a workspace has no connected Gmail
**Decision:** We will send all email through Resend with React Email templates, added by the first task that needs it. Emulated in CI and sandboxes; test credentials only outside production. Pigeon's own mail sends from `Pigeon <hello@trypigeon.app>`; workspace mail sends from `Ami at <workspace>` or the person's name at the workspace support address (Q-10).
**Context:** Every email matches the emails prototype word for word (Q-10, W-1, W-71, W-73, W-74).
**Consequences:** Verifying the trypigeon.app sending domain is a console step only a person can do; requested from the build owner at spec approval.
**Confirmation:** Emulated adapter tests assert sender, subject and body against the emails prototype.
**Revisit when:** Volume or deliverability needs a dedicated IP.
