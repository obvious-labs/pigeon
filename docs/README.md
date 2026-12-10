# Pigeon documentation

## Start here

- [Getting started](getting-started.md): run Pigeon locally with the Bird Seed
  demo workspace, no accounts needed.
- [Architecture](architecture.md): the layers, how a message flows, adapter
  modes, and background jobs.
- [Contributing](../CONTRIBUTING.md): branches, `pnpm check`, tests, migrations,
  and PRs.

## Guides

- [Adding a connector](guides/adding-a-connector.md)
- [Reporting a bug](reporting-a-bug.md): file a bug in the GitHub issues and
  how a fix reaches your workspace.
- [Self-hosting](self-hosting.md)

## Reference

- [Acceptance criteria](product/acceptance-criteria.md): what v1 promises, by
  persona and track. Criterion ids (W-12, K-6, C-10, …) appear throughout the
  code and the decision records.
- [Decision records](decisions/): why the stack and key behaviors are the way
  they are. Read the relevant one before proposing to change it.
- [Design system](../design/system/README.md): tokens, components, patterns,
  and the prototypes they came from.
- [Emulated adapters](../src/emulated/README.md): the doubles for every
  provider and for Ami, and their fault switches.
- [AGENTS.md](../AGENTS.md): the working rules, utility index, and patterns,
  written for AI coding agents and useful to people too.
- [Build lessons](build-lessons.md): what was learned during the v1 build
  that still applies; the full build diary is archived at the git tag
  `archive/design-extraction`.
