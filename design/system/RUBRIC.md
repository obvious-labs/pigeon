# Pigeon component rubric

Tailored from the skill's base rubric against Pigeon's prototypes (`design/prototypes/`, all eleven) and the acceptance criteria, sections Q-1 to Q-11. Drafted 2026-12-08 for build-owner review; score against this file once agreed. Each added line cites the prototypes it derives from (file and state).

## Feel

**Calm, warm, precise.** Ink on warm paper (`--ink #15171c` on `--ground #f2f3ef`) with violet for Ami and green for "done", from the shared `:root` token block identical in all eleven prototypes (verified: same md5 `6dc42c95` in every file). Pigeon must never look like: a dark-themed app (Q-1: no dark theme), a glassy or shadowed dashboard (Q-1: no shadows, no gradients — the only `box-shadow` uses in the prototypes are the dialog scrim `0 0 0 100vmax var(--scrim)` and the selected-row inset bar `inset 3px 0 0 var(--ink)`, answer.html), or an icon-sprinkled SaaS template (Q-1: no icon-library icons; the prototypes draw a handful of inline SVG glyphs — search, chevron, close — and one brand mark).

## Widths

Every component works at desktop (1440 × 1000 reference) and at 390 px phone, because Q-2 requires every screen at 390 px with no sideways scrolling and 44 px touch targets. The prototypes carry paired `-phone` states for every desktop state (e.g. answer.html `inbox` / `inbox-phone`), so phone is a story of the same component, never a second component. Control heights come from tokens (`--control-height: 44px`, `--control-height-sm: 40px` only inside dense desktop surfaces).

## Themes and modes

- **No dark theme** (Q-1). The dark values in the tokens (`--raised`, `--dark-line`, `--dark-text-*`, `--violet-on-dark`, `--green-on-dark`) are not a theme: they are the palette for content sitting on ink (`pg-on-ink` surfaces — the sidebar, the phone bars, answer.html state `inbox`). "On-ink" is a prop/context of a surface, not a mode.
- No density switch, no right-to-left, no high-contrast mode in v1. List them in DESIGN-SYSTEM.md as still to design if the roadmap asks.

## Content

- American English, no em dashes, none of the banned words (Q-5). Sentence case for page titles and buttons; the prototypes never use title case for actions ("Show more", "Skip to content", answer.html).
- Times as "10:36 AM", dates as "December 1st", money as "$29" (answer.html rows, billing.html states). Counts and times use the mono face (`--font-mono`, `pg-side-count`, `pg-row-time`).
- Long names must truncate with ellipsis, never wrap the layout (`pg-row-subject`, `pg-row-snip` use `text-overflow: ellipsis`, answer.html).

## Data

- Lists of conversations are the core data surface: `pg-rows`/`pg-row` with empty state (`inbox-empty-queue`, answer.html), "Show more" paging (`pg-show-more`), and per-row status chips. Every list pattern needs empty and error states; loading states do not appear in the prototypes and are not designed — flag, don't invent.
- Errors a person can cause: short title + one line of what to do next (Q-4), as in `inbox-cant-be-done` and `app-error` (answer.html). Server failure copy is fixed by Q-11 ("Something went wrong on our side").

## Accessibility target

WCAG 2.2 AA (the default; the build owner has not named another). The prototypes already set the floor: `:focus-visible` rings from `--focus-ring` (violet, 2px, offset 2px), a skip link on every shell state (`pg-skip`, answer.html), labelled icon buttons (`aria-label="Find"`, `aria-label="Wren Castellanos, account menu"`), `aria-current` on the open row and view, and `aria-pressed`/`aria-checked` on toggles. A component without these built in fails review.

## The scale test's three screens

Chosen from what the criteria leave out of scope and the roadmap implies:

1. **A reports page** (per-client reports are a top feature request in the demo data, answer.html state `inbox`) — needs stats, cards, tables: all exist.
2. **A notification-preferences page** — needs switches, fields, sections: all exist.
3. **A second connector's settings page beyond the six shown** — needs tiles, fields, dialogs: all exist.

Each must be buildable from existing things plus at most one new prop.

## Thresholds

- A thing drawn in two or more places, or once with states, is a component (the skill's default; the prototypes' `pg-` classes already follow this — 158 distinct classes, the top ones drawn hundreds of times).
- Split a thing when it grows past about 8 props, or when props only make sense together (e.g. a hypothetical `draft` prop on Button).

## Base rubric additions and changes

All 22 base lines stand unloosened. Added for Pigeon:

| # | Check | Passes when | Derived from |
| --- | --- | --- | --- |
| 23 | On-ink is a context, not a theme | Every dark-surface look is a prop or wrapper (`pg-on-ink`) using the `--*-on-dark` tokens; no component hardcodes a dark palette | answer.html `inbox` sidebar; Q-1 |
| 24 | Copy is Pigeon's | Every sample uses the prototypes' exact words; banned words (Q-5) appear nowhere in stories or docs | Q-5; all prototypes |
| 25 | One filled button per screen | Each screen sample shows at most one `pg-btn` filled (primary); destructive actions sit in confirm dialogs | Q-3; billing.html `billing-cancel` |
| 26 | Errors speak Pigeon's two lines | Error samples show short title + one next step (Q-4); the Q-11 server-failure copy appears verbatim in the app-error screen sample | Q-4, Q-11; answer.html `app-error`, `inbox-cant-be-done` |
| 27 | Phone is the same component | Every `-phone` state is a story of the desktop component (prop or media query), and the account/pages menus offer the same items at every width | Q-2, Q-7; answer.html `inbox`/`inbox-phone`, `page-menu-phone`, `bottom-menu-phone` |
| 28 | No invented visuals | No shadow, gradient, icon-library icon or dark theme anywhere in the system, matching Q-1; the only allowed shadows are the scrim and the selected-row inset | Q-1; token block, all prototypes |
