# Spec scrub tooling (archived, paused)

Tooling and findings from the paused work that served the Pigeon v1 spec
blueprint (source file `fl_UkC5qQum`, workspace artifact `art_sASnM1cZ`) as a
verbatim public page. That approach was withdrawn on 2026-12-10; the blueprint
is now source material for adapted docs content instead. This folder preserves
the working pipeline and what was learned, for whoever picks the verbatim
publish (or a diagram extraction) up later. Nothing here is imported by the
app; delete the folder if it is no longer wanted.

## What `scrub-spec.py` does

Verified pipeline that turns the exported blueprint HTML into a public-safe
static page. Run:
`python3 scripts/spec-scrub/scrub-spec.py <src.html> <out.html>`

It removes Obvious viewer plumbing only:

1. Three host-bridge scripts (`data-obvious-bridge`,
   `data-obvious-application-bridge` (carries the artifact id and the
   internal bundle URL), `data-obvious-blueprint-edit-source-map`). The
   blueprint runtime and bundled page-code scripts carry the interactions
   and stay.
2. Viewer edit-overlay divs (`obvious-region-*`).
3. Viewer-plumbing attributes: `data-snapshot-ref`, `data-obvious-anchor`,
   `data-obvious-edit-source-selector`, `data-obvious-mark-cursor`.
4. The `obvious-edit-mode` class on `<html>` only (CSS selectors keep their
   rules; they simply never match).
5. Converts the two em dashes in user-visible copy (one prose sentence, one
   runtime-generated PR tooltip). Em dashes inside CSS comments and the
   blank-cell regex are left alone (invisible or technical).

It then proves zero of these patterns remain: `todo_*`, `OD-n`, `DB-n`,
`art_*`, `th_*`, `prj_*`, `cmp_*`, `woc_*`, `app.obvious.ai`,
`/prepare/artifacts`, `*@obvious.ai`, plus the viewer tokens in markup.

## Findings worth keeping

1. **The export bakes runtime boot state into the HTML, which disables every
   interaction on a fresh load.** `initializeBlueprintRuntime()` in the
   blueprint runtime returns early when
   `<html data-blueprint-runtime="ready">` is present, and the serialized
   `data-bp-sidebar-wired` / `data-bp-theme-wired` / `data-bp-search-wired`
   attributes make the wiring guards skip attaching listeners. Stripping
   those attributes re-enables the sidebar toggle, theme toggle and search
   palette (verified in a browser: sidebar opened, theme flipped to dark,
   Ctrl+K palette opened). Any future verbatim publish must strip:
   `data-blueprint-runtime`, `data-bp-chrome-ready`,
   `data-bp-sidebar-wired`, `data-bp-theme-wired`, `data-bp-search-wired`
   (the scrub script does).
2. **Leak scan of the blueprint source**: only one internal id in the whole
   1.0 MB page (`art_*`, twice, both inside the removed application-bridge
   script). No `todo_*`, `OD-n`, `DB-n`, people names, `@obvious.ai`
   addresses, or app.obvious.ai URLs. The GitHub repo name
   `obvious-labs/pigeon` appears in prose and is public. Sections 17-19
   (verification plan, criteria vs prototypes, accounts and access) carry
   build-process content: they ship only if the owner opts in.
3. **Fonts**: the blueprint loads Booton from the public obvious.ai font CDN
   and Geist Mono from Google Fonts, both with fallbacks. Kept as-is in the
   scrubbed page; flagged rather than vendored.
4. **Mobile**: at 390 px the exported blueprint (original, unscrubbed) has a
   427 px page scroll width caused by the 760 px-wide FIG. 01 SVG; identical
   before and after scrubbing, so it is inherent to the export, not scrub
   damage. The 390 layout otherwise works (sticky section bar, search,
   theme).
5. **Serving**: a `public/spec.html` asset plus a single `rewrites()` entry
   in `next.config.ts` (`/spec` -> `/spec.html`) served the page verbatim on
   a dev server; `public/spec.html` needs a `.prettierignore` entry (format
   check reformats it otherwise). Both edits were discarded with the
   withdrawn approach; trivial to redo.
6. **Schema drift vs main**: the blueprint says 33 tables; the repo at
   #339's head has 35 (`auth.ts` 7, `inbox.ts` 10, `flocks.ts` 9,
   `connectors.ts` 5, `billing.ts` 4). Any adapted schema content must use
   the current tree, not the blueprint's counts.

## Evidence (sandbox paths, not in the repo)

Screenshots from the browser walk of the scrubbed page live under
`/home/user/work/evidence/` on the repo sandbox (`spec-1280-top.png`,
`spec-1280-schema.png`, `spec-1280-sidebar-open.png` (dark, sidebar open),
`spec-1280-search.png`, `spec-390-top.png`, plus `orig-sidebar.png` for the
original's identical sidebar behavior). Regenerable; not committed.
