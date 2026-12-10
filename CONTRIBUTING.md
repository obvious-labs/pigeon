# Contributing to Pigeon

Thanks for helping. This page covers how a change gets from your machine to
`main`. If you haven't run Pigeon yet, start with
[docs/getting-started.md](docs/getting-started.md).

## Before you start

Pigeon is fully open source, not open core, under the AGPL-3.0: you can run,
read and change it freely, and anything you contribute stays under that
license.

- **Bugs:** open an issue with what you did, what you expected, and what
  happened. Screenshots help for anything visual.
- **Small fixes** (typos, clear bugs, missing tests): open a PR directly.
- **Features and behavior changes:** open an issue first. A pull request with
  no linked issue may be closed. Pigeon's behavior is pinned by
  [`acceptance-criteria.md`](acceptance-criteria.md) and the
  prototypes in `design/prototypes/`, so a change to what a screen does or says
  needs agreement before code.
- **Security problems:** don't open an issue. Follow [SECURITY.md](SECURITY.md).

## The workflow

1. **Branch from `main`** and name the branch for the task
   (`fix-snooze-count`, `slack-thread-replies`). Keep branches short-lived and
   rebase on `main` when it moves. Don't stack your branch on someone else's
   unmerged one.
2. **Make one change per PR.** Small PRs get reviewed and merged faster.
   Unrelated cleanups go in their own PR.
3. **Run `pnpm check`** before pushing. It runs typecheck, lint, format check,
   knip (unused code), the schema-vs-migrations check, and every test. It needs
   no network and no secrets, and takes about four minutes. CI runs the same
   commands in parallel.
4. **Open a PR** that says what changed and why, and how you verified it. For
   UI changes, include before and after screenshots at 1280 px and 390 px wide.
5. **Squash-merge** once CI is green and a maintainer approves.

### Commit and PR titles

Use [Conventional Commits](https://www.conventionalcommits.org/) with the area
as the scope, as in the existing history:

```
fix(widget): pad the chat actions row above the composer
feat(flocks): link a flock to a GitHub pull request
docs(readme): add the self-hosting link
```

## Where code goes

The short version: **logic lives in `src/core/`, edges stay thin, and only
`src/data-access/` touches the database tables.** Lint rules enforce the
layers, so if a rule blocks an import, the code is in the wrong folder.
Please don't disable the rule inline.

[docs/architecture.md](docs/architecture.md) explains the layers. The
"Where things go" table in [AGENTS.md](AGENTS.md) is the quick reference.

Before writing a helper, search the utility index in AGENTS.md. If you add a
shared helper, add a line to that index.

## Tests

- **Unit tests** (`*.test.ts`) sit next to the code and do no I/O.
- **Database tests** (`*.db.test.ts`) get their own in-process PGlite database
  through `testDb()` from `@/testing` and build rows with the factories in
  `src/testing/factories.ts`.
- **No test calls a real provider or a real model.** Use the doubles in
  `src/emulated/`.
- A bug fix comes with a test that fails without the fix.

```bash
pnpm test:unit     # fast, pure logic
pnpm test:db       # PGlite-backed tests
pnpm test:watch    # both, in watch mode
```

## Database changes

1. Edit the schema in `src/db/schema/`.
2. Run `pnpm db:generate` and **read the generated SQL**.
3. Commit the schema change and the migration together.

Rules:

- **Expand, then contract.** Add columns as nullable or with a default; set
  `NOT NULL` or drop columns in a later, separate PR. `main` must always be
  deployable, and migrations run before the new code goes live.
- **Never edit a migration that's already on `main`.**
- If `main` gains a migration while your PR is open, delete yours, rebase, and
  run `pnpm db:generate` again. Don't hand-merge the migration metadata.

## Decision records

Significant choices (a new dependency, a new provider, a change to how data
flows) get a short record in `docs/decisions/`. Copy the shape of an existing
one: Status, Decision, Context, Consequences, and "Revisit when". Read the
existing records before reopening a settled choice.

## UI changes

- Build from the design system in `design/system/` (tokens, then components,
  then patterns). A screen never draws its own sidebar, menus, or header.
- Match the prototype's layout and exact words. Where the acceptance criteria
  and a prototype disagree, the criteria win.
- Check both 1280 px and 390 px widths, and run an accessibility check
  (WCAG 2.2 AA).
- UI copy is in American English.

## Using AI coding agents

You're welcome to work with Claude Code, Cursor, Codex, or any other agent.
[AGENTS.md](AGENTS.md) (also linked as `CLAUDE.md`) is written for them, and
the vendored skills in `.claude/skills/` cover the Vercel and Next.js APIs.

You're responsible for every line you submit, whoever wrote it. Read the diff
before you open the PR, and say in the description if an agent wrote most of
it. You must understand the change and have seen it working locally. Pull
request text describes the code only: no customer names, contact details or
support links.

## Code of conduct

Everyone taking part is expected to follow the
[Code of Conduct](CODE_OF_CONDUCT.md).

## License

Contributions are inbound = outbound: by submitting a contribution you agree
it is licensed under the project's license (AGPL-3.0), and no rights beyond
that are claimed. There is no CLA and nothing to sign beyond the DCO. Pigeon
is fully open source, not open core: you can run, read and change it freely
under those terms.

Every commit must carry a DCO sign-off — a

    Signed-off-by: Name <email>

trailer on the commit message, typically added with `git commit -s` using the
name and email you author commits with. (A repo-side CI check for the trailer
is a small follow-up; until it lands, reviewers hold commits missing a
sign-off.) This is decision 0026 in `docs/decisions/`.
