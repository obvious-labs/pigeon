# Pigeon documentation

Pigeon is an open-source shared inbox that sorts every customer message,
drafts the reply, and tells people when their fix ships. Run it locally in a
few minutes, or deploy your own copy to Vercel with one click.

![How a conversation moves through Pigeon. It arrives by email, Slack or chat. Ami sorts it, checks the connected tools and drafts a reply. Then the pigeonhole's setting decides: Ami sends alone, a person approves first, or the draft waits for a person to send.](../public/docs-diagrams/conversation-path.svg)
A conversation's path through Pigeon. At Send, Ami sends alone. At Ask first, a
person approves and then Ami sends. At Draft only, drafts wait in a queue and a
person sends the reply as themselves.

## Start here

- [Getting started](getting-started.md): run Pigeon locally with the Bird Seed
  demo workspace, no accounts needed.
- [Architecture](architecture.md): the layers, how a message flows, adapter
  modes, and background jobs.
- [Contributing](../CONTRIBUTING.md): branches, `pnpm check`, tests, migrations,
  and PRs.

## Guides

- [Adding a connector](guides/adding-a-connector.md): the pattern every
  provider follows, from adapter to Connectors card.
- [Reporting a bug](reporting-a-bug.md): file a bug in the GitHub issues and
  how a fix reaches your workspace.
- [Self-hosting](self-hosting.md): deploy your own Pigeon to Vercel in one
  click, on the free Hobby plan.

## Reference

- [Acceptance criteria](product/acceptance-criteria.md): what v1 promises, by
  persona and track. Criterion ids (W-12, K-6, C-10, …) appear throughout the
  code.
- [Design system](../design/system/README.md): tokens, components, patterns,
  and the prototypes they came from.
- [Emulated adapters](../src/emulated/README.md): the doubles for every
  provider and for Ami, and their fault switches.
- [AGENTS.md](../AGENTS.md): the working rules, utility index, and patterns,
  written for AI coding agents and useful to people too.
- [Build lessons](build-lessons.md): what was learned during the v1 build
  that still applies; the full build diary is archived at the git tag
  `archive/design-extraction`.
