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

- **2026-12-09 — A red failure family, criteria-driven (woc_er8).** The
  eleven prototypes draw no failure hue: their error screen renders in plain
  ink on ground and their strongest state color is orange (warning). Rev 11
  orders failure tones the prototypes never drew, so `tokens.css` gains
  `--red` `#b3402e`, `--red-tint` `#f6e4df` and `--red-on-dark` `#f0a08e`,
  following the green family's structure, with ink text on the tint as the
  notice and chips draw it. Measured contrast on the surfaces it draws: ink
  on tint 14.6:1, ground on red 5.1:1, tint on red 4.6:1, red-on-dark on ink
  8.6:1. The generated Foundations/Color page picks the new tokens up at the
  next `ds.mjs build` run (not rerun here; no extraction changed).

- **2026-12-09 — ErrorState and GlobalErrorState, two surfaces of one
  failure voice (woc_er8).** ErrorState composes EmptyState and draws the
  same `.pg-empty` look because the prototype's app-error screen
  (`answer.html#app-error`) draws exactly that markup; the concepts stay
  separate (role default `alert`, the wording slots, its own contract
  section) — a shared-root pair like Banner/PageBanner, not a copy. The
  root boundary gets its own `GlobalErrorState` + `global-error.css` with
  raw values on purpose: global-error replaces the whole document, so the
  tokens and shell may be what failed. Button's busy spinner is
  button-local styling (`currentColor`, 0.6s cycle, slowed under reduced
  motion; the prototypes draw no spinner), ready to hand its internals to a
  library Spinner if dsComponents1 ships one. The failure Toast stays
  polite (`role="status"`); failures people must read and act on belong in
  the failure Notice on the page.
- **2026-12-09 — The six primitives the app was still hand-drawing (change order rev 10).**
  Icon (the stroke glyphs close, chevron-down, menu, find, copied from the
  prototype SVGs), Textarea (owning its "N of M" character counter via
  maxLength), Skeleton, Spinner, Table (typed columns, real th/td) and
  CountBadge (the sidebar's mono count, lifted from side-item.css). Skeleton
  and Spinner have no prototype source — the prototypes draw no loading
  state — so they are authored from the tokens' calm register: a pulse, no
  shimmer; the violet arc on the line track. The AmiWaiting pattern composes
  Card + Spinner + Skeleton for the Ask Ami long wait. The pigeon mark left
  Brand.tsx as the exported PigeonMark so app views stop re-drawing it
  inline. App call sites switched: PhoneFrame's four icons, the pigeonhole
  description textarea, the billing invoice list (Table), the sidebar counts
  (SideItem → CountBadge), and the pigeon marks on the auth, site and
  connectors views.
- **2026-12-09 — MenuPopover is in-house, not a dependency.** The design
  system imports react and its own modules only (the eslint boundary), so
  the popover composes the existing `Menu`, `MenuItem` and `Sheet` with the
  same hand-rolled focus discipline the Dialog uses, rather than adding
  Radix or floating-ui. The prototypes' menu markup is exactly the `pg-menu`
  classes this module ships; the popover only adds the behavior (open/close,
  Escape, outside click, arrows, focus return, flip) the call sites used to
  hand-roll.

- **2026-12-09 — The phone Menu sheet keeps its two `role="menu"` runs.**
  The account Menu sheet body is composite (workspace run, person block,
  account run), so it renders through `contentRole="none"` — the content
  must not sit inside a single `role="menu"`. The drawer structure guard
  pins the menu/menuitem ancestry; the Pages and Find shell sheets stay on
  their own dialog behavior (they are not menus).
- **2026-12-09 — Mascot component (rev 10, criterion woc_dsAssets1).** Added
  `components/Mascot.tsx` with a "perched" variant (the rail bird's hex art,
  whose fills are illustration colors, not tokens) and a "badge" variant (the
  tune prototype's token-colored header bird, preserving its recorded
  `var(--gray)` drift). Onboarding and the Ami page now render it; the inline
  hex bird in setup-wizard.tsx is deleted, and the widget's inline styles are
  folded into chat-widget.css. Site/connectors tokenization (rev 11) added
  measured-usage rungs to tokens.css: `--text-xl/2xl/3xl`, `--display-xs`,
  `--space-5h/9/9h`, `--size-icon*`, `--hairline`, `--border-heavy*`,
  `--content-max-copy`, `--site-col-basis`. One-off structural dimensions
  (grid minimums, single-use flex bases and max-widths, media breakpoints)
  stay literal by allowance — see DESIGN-SYSTEM.md, "One-off structural
  dimensions".

- **2026-12-10 — Dialog form directive outranks the prototypes (build
  owner, in chat, todo_B9zKPdtC).** Three new rules in DESIGN-SYSTEM.md,
  "Dialog forms and action rows": form controls inside a dialog span the
  dialog's full content width (`.pg-field--narrow` is the explicit opt-out);
  stacked-form gaps are the named `--form-gap-*` tokens (label→control 8px,
  control→helper 6px, group→group 24px); the primary action sits rightmost
  in every dialog and action row, cancel/secondary to its left, passed in
  that DOM order so the tab order is unchanged. The prototypes draw 360px
  fields, eyeballed gaps and primary-left confirm rows — recorded in
  DESIGN-SYSTEM.md as superseded in app code, not fixed in the reference.

