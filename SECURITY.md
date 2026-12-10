# Security policy

Pigeon handles other companies' customer conversations, billing details, and
OAuth tokens for their tools. We take reports seriously and are grateful for
them.

## Reporting a vulnerability

**Please don't open a public issue, discussion, or PR for a security problem.**

Report it privately through GitHub:
**Security → Report a vulnerability** on this repository, or by email to
**[ashley@obvious.ai](mailto:ashley@obvious.ai)** if you can't use the form.

<!-- TODO(open-source): turn on private vulnerability reporting in the repo's
settings (Settings → Code security). -->

Please include:

- what the problem is and where (file, route, or screen)
- steps to reproduce, or a proof of concept
- what an attacker could do with it
- whether it's been disclosed anywhere else

## What to expect

- We'll acknowledge your report within **3 business days**.
- We'll confirm or rule out the problem, and tell you the plan, within
  **10 business days**.
- We'll keep you updated until it's fixed, and credit you in the advisory
  unless you'd rather we didn't.
- Please give us reasonable time to ship a fix before disclosing publicly. We
  aim for 90 days at most, and much less for anything severe.

<!-- TODO(open-source): confirm these response times are ones you can keep. -->

## Scope

In scope:

- this repository's code
- the hosted service at trypigeon.app, **tested only against a workspace you
  created yourself**

Out of scope:

- denial of service and volume-based attacks
- social engineering of maintainers or users
- issues in third-party services (report those to the provider), unless
  Pigeon's use of them is the problem
- reports from automated scanners with no demonstrated impact

Don't access, change, or delete data that isn't yours. If you reach another
workspace's data by accident, stop, and tell us what you saw in your report.

## Supported versions

Pigeon has no versioned releases yet. Fixes go to `main` and are deployed from
there. If you run your own deployment, stay current with `main`.

## Areas we'd most like reviewed

- **Tenant isolation.** Every query is scoped by `organizationId`
  (`src/data-access/scoping.ts`). Any way to read or change another workspace's
  data is the most serious class of bug.
- **Webhook and OAuth verification.** Inbound email, Slack events, Stripe, and
  the connector callbacks (`src/integrations/signatures.ts`,
  `src/integrations/signed-state.ts`).
- **The chat widget's public endpoints** (`/api/widget/*`) and their site
  allow-list.
- **Ami's guardrails.** Sends that skip approval, refunds above the cap, or
  prompt injection through customer messages that leads Ami to act.
- **The dev-only routes** (`/api/dev/*`), which must 404 on every deployment.
