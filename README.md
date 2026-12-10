# Pigeon

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fobvious-labs%2Fpigeon&project-name=pigeon&env=BETTER_AUTH_SECRET%2CRESEND_API_KEY%2CAI_GATEWAY_API_KEY%2CAI_GATEWAY_MODEL%2CAPP_URL%2CBETTER_AUTH_TRUSTED_ORIGINS%2CCRON_SECRET%2CEMAIL_FROM%2CFEEDBACK_ISSUE_REPO%2CGITHUB_APP_CLIENT_ID%2CGITHUB_APP_CLIENT_SECRET%2CGITHUB_APP_ID%2CGITHUB_APP_SLUG%2CGITHUB_PRIVATE_KEY%2CGOOGLE_OAUTH_CLIENT_ID%2CGOOGLE_OAUTH_CLIENT_SECRET%2CNOTION_OAUTH_CLIENT_ID%2CNOTION_OAUTH_CLIENT_SECRET%2CSLACK_CLIENT_ID%2CSLACK_CLIENT_SECRET%2CSLACK_FEEDBACK_WEBHOOK_URL%2CSLACK_SIGNING_SECRET%2CSLACK_SIGNUP_WEBHOOK_URL%2CSTRIPE_SECRET_KEY%2CSTRIPE_WEBHOOK_SECRET)

**A shared inbox for software companies.** Email, Slack, and a chat widget
land in one inbox. Ami, Pigeon's AI, sorts each conversation into a
pigeonhole and drafts a reply. People approve, edit, take over, or undo.

<!-- TODO(open-source): add a screenshot or short GIF of the inbox here. -->

> **Status:** v1 is feature-complete against its
> [125 acceptance criteria](acceptance-criteria.md) and runs in production at
> [trypigeon.app](https://trypigeon.app). The code is young: expect rough
> edges, and expect the internals to keep moving.

## What it does

- **One inbox.** Gmail, Slack shared channels, and an embeddable chat widget
  feed the same queues.
- **Ami sorts and drafts.** Every message is sorted into a pigeonhole (Bug,
  Billing, How-to, …) with a confidence score. Above the threshold Ami drafts
  a reply. Below it, or when the message is about contracts or money, the
  conversation goes to a person.
- **People stay in charge.** Drafts wait for approval. You choose what Ami may
  send on its own, per pigeonhole, and every action Ami takes can be undone.
- **Flocks.** When several customers report the same problem, Ami groups them
  into a flock. Link the flock to a GitHub issue, and when the fix ships,
  Return flight tells everyone who reported it.
- **Connectors.** Gmail, Slack, Stripe (customer context and capped refunds),
  Notion (read-only lookups), GitHub, and the chat widget.

## Quick start

You need Node 24, pnpm 10, and a Postgres 17 database you can throw away.

```bash
pnpm install
cp .env.example .env.local   # then set DATABASE_URL and ALLOW_TEST_SIGNIN=1
pnpm db:seed                 # migrate, then load the Bird Seed demo workspace
pnpm dev
```

Then open
<http://localhost:3000/api/dev/test-sign-in?email=wren.castellanos%40birdseed.example>
to sign in as a seeded user. No external accounts are needed: every provider
runs as an emulated double locally.

The full walkthrough is in [docs/getting-started.md](docs/getting-started.md).

## Documentation

| Doc                                                     | For                                                  |
| ------------------------------------------------------- | ---------------------------------------------------- |
| [Getting started](docs/getting-started.md)              | Running Pigeon on your machine with demo data        |
| [Architecture](docs/architecture.md)                    | How the code is organized and why                    |
| [Contributing](CONTRIBUTING.md)                         | Making a change and getting it merged                |
| [Self-hosting](docs/self-hosting.md)                    | Running your own deployment                          |
| [Adding a connector](docs/guides/adding-a-connector.md) | Integrating a new provider                           |
| [Decision records](docs/decisions/)                     | Why the stack and key behaviors are the way they are |
| [Acceptance criteria](acceptance-criteria.md)           | What v1 promises, screen by screen                   |
| [Design system](design/system/README.md)                | Tokens, components, and the rules of the look        |
| [AGENTS.md](AGENTS.md)                                  | The working rules, written for AI coding agents      |

## Tech stack

Next.js 16 (App Router) · React 19 · TypeScript · Postgres with Drizzle ORM ·
Better Auth · Resend · Stripe · Vercel AI Gateway · Vitest with PGlite ·
Tailwind CSS 4. Hosted on Vercel with Neon Postgres.

## Built with AI agents

Most of Pigeon was written by AI coding agents working from the acceptance
criteria and the design prototypes, with a person making the decisions.
[AGENTS.md](AGENTS.md) holds the rules they follow, and the lint rules in
`eslint.config.ts` enforce most of them. Contributions written with or without
AI help are welcome; see [CONTRIBUTING.md](CONTRIBUTING.md).

## Security

Please don't open public issues for vulnerabilities. See
[SECURITY.md](SECURITY.md).

## License

Pigeon is licensed under the [GNU Affero General Public License, Version
3](LICENSE) (copyright "Pigeon contributors"). Contributions are inbound =
outbound: by submitting a contribution you agree it is licensed under the
AGPL-3.0, and no rights beyond that are claimed — no CLA, no copyright
assignment ([decision 0024](docs/decisions/0024-open-source-phase-0.md), item
6; DCO sign-off per [decision
0026](docs/decisions/0026-contributor-terms-dco.md)). The bundled fonts
(Inter, JetBrains Mono, Bricolage Grotesque) are under the SIL Open Font
License 1.1.
