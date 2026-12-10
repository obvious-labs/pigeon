# 0024: The public docs render at build time from an allowlist

**Status:** accepted 2026-12-10 (build-owner request: publish the repo's docs
on the marketing site; task todo_TZFclTcE)

**Decision:** The docs pages on the public site are generated at build time,
not rendered per request. A generator script reads the allowlisted
`docs/**/*.md` files, parses them into typed blocks, and writes
`src/app/(site)/docs/_content.ts`, which the route imports. The generated
module is committed, so `next build` needs no markdown dependency and the
request path reads plain typed data only. CI (`docs:check`) regenerates and
fails on drift, so the committed module never goes stale.

**Pipeline choice:** The repo leaned on no markdown tooling (no remark,
unified, or MDX dependency existed), so the choice was free. Adding a
runtime renderer (remark/unified) would put that dependency in the request
path, against the brief; `@next/mdx` would mean renaming every doc to `.mdx`
and importing pages as components, which fights the docs being plain
markdown read on GitHub. The generator reuses the repo's own tooling
(`tsx`), which keeps the site's zero-markdown-dependency property and lets
the docs stay plain `.md` files.

**Allowlist, not blocklist:** `src/app/(site)/docs/_allowlist.ts` lists the
only top-level files and folders that render on the site. Build notes
(`BUILD-NOTES.md`), the internal decision records (`docs/decisions/`), and
bug or audit reports are excluded by not being listed, so a new internal
file can never leak onto the site by appearing on disk. TODO 1.4's doc
moves touch this one module. A decision-record URL 404s on the site by
construction: the route renders only what the generator emitted. README
sidebar entries whose target is not on the site (this record, build notes,
`CONTRIBUTING.md`) link to the file on GitHub instead, so the sidebar has
no dead link and the internal records stay discoverable in the repo.

**Consequences:** Editing a doc requires rerunning `pnpm docs:build` (CI
enforces it). The markdown features the parser supports are the ones the
docs use: headings, paragraphs, lists, code fences, tables, and inline
links, code, and emphasis. A doc that needs more moves the parser forward
deliberately. The sidebar's structure is `docs/README.md`'s own headings
and link list; a docs page that exists on disk but is not listed in the
README still renders and is reachable by URL, and the generator reports
the omission at build time.
