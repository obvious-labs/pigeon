# Decisions

Dated calls on new things, merges and accepted exceptions. Check this file
before asking the same question again.

- **2026-12-08 — Sign-in and onboarding frames added (6 layouts, not 4).**
  The plan listed 4 layouts, but the skill's checker requires every screen to
  name the layout it sits in, and the first-run screens (sign-in, sent link,
  expired link, invite acceptance) sit in a centered-brand card frame, not the
  app shell. Added `auth-frame` and `onboard-frame` as layouts. The plan's
  other two additions from the candidates run: `account-trigger` (the account
  menu button in the sidebar foot, drawn on every signed-in screen) and
  `banner` as a component alongside the `page-banner` pattern (the pattern
  composes the component with its action button; both are in the contract).
  Approved with the extraction plan by the build owner; the count change is
  recorded here.

- **2026-12-08 — One token tier, not two.** The prototypes already ship a
  104-property semantic `:root` block, identical in all eleven files. Kept as
  the single tier in `tokens.css` rather than layering a rename over it; the
  only additions are type-scale, weight and leading tokens named from
  measured usage. Reason: a second tier changes no meaning and desyncs the
  reference rendering from the prototypes. Accepted exception to the skill's
  two-tier default.

- **2026-12-08 — Generated reference files live in `reference/`, not
  `patterns/`.** The skill writes the reference CSS to `design/system/
  patterns/`, but this build gives `patterns/` and `layouts/` to a second
  worker who composes real components there. The build's generated files are
  relocated to `design/system/reference/` (patterns.html + the CSS the
  reference renders from); Storybook serves that directory at
  `/design-reference`. Never edit `reference/` — rerun the build.

- **2026-12-08 — Intended same-root pairs are exceptions, not copies.**
  The build's copy check flags two pairs that share a root class by design:
  the Banner component and the Page banner pattern both draw `.pg-banner`
  (the pattern is that banner sized for a page top, per its rules), and the
  Chat widget pattern and the Widget page layout both draw `.pg-widget` (the
  layout is the page that hosts the widget). Accepted as written exceptions;
  do not merge them into one thing.

- **2026-12-08 — `compare` reference captures include prototype chrome; story
  samples are correct.** Running `ds.mjs compare` against the built Storybook
  reported 72 match / 124 differ, but inspection of the diff pairs shows the
  story renders are the correct, clean product UI while the `ds-work/ref`
  screenshots include the prototypes' own state-switcher notice ("Saved from
  the live app … One state shows at a time") and, for some states, the
  unapplied default view. Verified by inspection on `dialog--Confirm`,
  `app-shell--Desktop` and `screen-site-privacy--Desktop`; component-level
  samples (small element crops) match at 0.0% and are unaffected. Reference
  screenshots are treated as unreliable for viewport-sized samples (screens,
  layouts, fixed overlays); do not reshape samples or loosen `--threshold`
  to chase them. Reported as a prototype-to-design-system skill bug.

- **2026-12-08 — Drift recorded, not fixed.** Website text colors (#1b1b1b,
  #333), untokened body sizes (15/17/18/20/21px) and website display sizes
  (26–110px) stay as the prototypes drew them and are listed in
  `DESIGN-SYSTEM.md`. The system does not redesign the prototypes.
