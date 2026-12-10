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
- [Self-hosting](self-hosting.md)

## Reference

- [Acceptance criteria](../acceptance-criteria.md): what v1 promises, by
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
- [Build notes](BUILD-NOTES.md): what was learned during the v1 build.

<!-- TODO(open-source): BUILD-NOTES.md and some decision records mention
internal hosts, sandbox paths, database names and task ids. Scrub or split
them before publishing. -->
