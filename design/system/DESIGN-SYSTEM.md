# Pigeon design system — the rules of the look

Every rule below cites its evidence: a count from the capture of all eleven
prototypes (`ds-work/usage.json`, 277 states) or a specific prototype state.
Nothing here is invented. The prototypes are the truth; where they disagree
with each other it is recorded as drift, not fixed.

## Themes

- **No dark mode.** No `prefers-color-scheme` media rule in any prototype.
  Dark surfaces are explicit tokens: `--ink` for full dark pages and rails,
  `--raised` for the raised dark panel, with the `*-on-dark` text and marker
  colors for content drawn on them. (0 dark-scheme rules; `--ink` used as a
  background 1,496 times, `--raised` 528.)
- **Paper, not gray:** the app page is `--ground` (#f2f3ef, 423 uses) and the
  public website uses `--surface` white blocks on it.

## Color roles

- **One action color: violet.** `--violet` carries the brand, links, the
  primary button and focus (background 341 uses). It never signals status.
- **Green is the good state** — connected, paid, sent (background 1,260
  uses as `--green-tint`; text `--green-text` on light panels).
- **Orange is the warning state** (`--orange-tint`), black `--ink` is
  urgent. See the marker tokens: every marker has an `-on-ink` text color
  for when the marker chip is drawn dark.
- **Red is the failure state** — criteria-driven (woc_er8 orders failure
  tones the prototypes never drew): the eleven prototypes draw no failure
  hue, so the library adds `--red` / `--red-tint` / `--red-on-dark` following
  the green family's structure, with ink text on the tint as the notice and
  chips draw it. Calm on purpose: the prototype's app-error screen renders
  its failure in plain ink on ground.
- **Text on paper:** `--text` for copy, `--text-secondary` for supporting
  copy, `--text-meta` for timestamps and counts (4,804 uses).

## Shadows and gradients

- **Two shadows, no gradients.** The active sidebar item carries an inset
  3px ink bar (31 elements); dialogs and popovers carry
  `0 4px 16px rgba(0,0,0,.2)` (5 elements). Nothing else casts a shadow;
  depth comes from borders (`--border` 1,637 soft / 1,476 standard uses)
  and surface color, never from elevation.

## Icons

- **Inline SVG glyphs, no icon set, no icon font.** Icons are drawn
  per-prototype as small inline SVGs (arrows, plus, close, menu). Brand and
  product art are SVG/JPG assets in `assets/` (20 captured): the pigeon
  mark, the Ami mascot, and one image per connector (Gmail, Slack, Stripe,
  Notion, Sentry, Linear, GitHub).

## Type

- **Families:** Bricolage Grotesque (variable 200–800) for headlines and
  brand; Inter 400/500/600 for everything else; JetBrains Mono 400/500 for
  IDs, code and email addresses. `fonts.css` has the `@font-face` rules.
- **Scale** (see `tokens.css` for the counts): 12px is the workhorse
  (14,703 measured uses — meta, labels, buttons), 14px conversation text,
  16px page intros; 22/28px page and section titles; 48px website
  headlines. Body copy and titles both lead at 1.45; 12px text leads at 1.4.
- **Uppercase labels:** labels and buttons on small controls are uppercase
  Inter with `--tracking-label` (.08em) — 525 uppercase runs measured.
- **Weights:** 400 body, 500 medium, 600 semibold, 700 bold; 800 only for
  the display font on the website.

## Radii and spacing

- **Radius:** the pill (999px) dominates (4,060 uses — chips, markers,
  buttons, avatars). Cards sit at 10–28px (`--radius-sm` … `--radius-2xl`);
  the quiet 4px default covers small chips and rows (8,263 uses).
  Chat bubbles corner toward their speaker:
  `--radius-bubble` / `--radius-bubble-own`.
- **Spacing:** a 4px base scale with half steps (`--space-1h` 6px is the
  most-used gap in the product, 9,249 uses; then 12, 20, 8, 10px). No
  arbitrary values — component code takes spacing from these tokens only.
- **Controls:** inputs and buttons are 40–56px tall (`--control-height*`);
  the default control is 44px.

## Buttons

- **One filled (primary) button per screen.** Every app screen state shows
  exactly one violet filled button; the rest are secondary (outlined) or
  quiet (text). Destructive actions only ever appear inside a confirm
  dialog. (Walked across all 57 screens; see RUBRIC.md P-4.)
- **Large buttons** (`--control-height-lg`) appear only on auth and
  onboarding forms (first-run.html sign-in and onboarding states, team.html
  invite states, visit.html site states).

## The sticky shell

The prototypes scroll the whole sidebar; the build owner's request of
Dec 10 2026 outranks them: the header and the user menu entry point never
scroll away. One source of truth, the shell frame (`src/ui/shell/shell.css`),
so every surface using the pattern gets the behavior at once:

- **Phone (below 800px):** the ink top bar (logo, Pages) is `position:
  sticky` at the top and the dock (Find, Menu) is `position: fixed` at the
  bottom; page content scrolls between them, under the bar. The bar's
  background is the solid `--ink` token, so scrolled content never shows
  through the words (no translucency, no blur).
- **Desktop (800px and up):** the sidebar stays pinned (sticky, full
  viewport height); the brand stays at its top and the account block —
  the user menu's trigger — stays at its foot, while the middle (Find,
  views, pigeonholes, the Ami status line, Feedback) scrolls inside
  `.shell-side-scroll` (`min-height: 0`, `overscroll-behavior: contain`).
  The account block renders outside the scroll region, so its popover can
  never be clipped by it; the account menu keeps its flip-above placement.
- **No layout shift:** the scroll regions are the shell's own (`
  .shell-main` at desktop, the document at phone), so no page adds a
  second scrollbar, and nothing hides under a bar at top-of-page.

## Focus, motion, copy

- **Focus:** a 2px violet ring (`--focus-ring`), offset 2px; on dark
  surfaces the ring switches to `--focus-ring-on-ink`. Skip links lead
  every app page (`pg-skip`).
- **Motion:** micro-transitions only, `.15s` (`--motion-quick`). No page
  transitions, no entrance animations.
- **Copy:** short, second person, no exclamation marks. Buttons are verbs
  ("Send", "Got it", "Connect"). Money reads `$5.00`; dates read
  "Dec 8". Sentence case everywhere except uppercase tracked labels.
  Full rules in `CONTENT.md` once the build owner confirms the draft.

## Token tiers

The prototypes already ship one semantic token block (104 properties, the
identical `:root` in all eleven files), and its names are already semantic
(`--text-secondary`, `--line-soft`, `--green-panel`). We keep that block as
the single tier in `tokens.css` rather than layering a second rename over it:
a rename would change nothing about meaning and would desync the reference
rendering from the prototypes. The type-scale, weight and leading tokens
(`--text-xs` …, `--weight-*`, `--leading-*`) are the one addition — the
prototypes size text with raw values; those sizes are named from measured
usage, never invented.

## Drift (recorded, not fixed)

- **Website text colors:** visit.html copy uses raw `#1b1b1b` (7,982 uses)
  and `#333` (277) instead of `--text`. Website-only; app screens use the
  tokens.
- **Body sizes without tokens:** 15px (564), 17px (73), 18px (89), 20px
  (69), 21px (68) appear too rarely to name; use the nearest scale step or
  the prototype's value in the reference only.
  Superseded in app code (Dec 9, rev 11): site.css and connectors.css now
  carry 17/18/20px as the `--text-xl/--text-2xl/--text-3xl` tokens; the
  note still describes the reference sheets.
- **Website display sizes:** 26, 30, 32, 34, 36, 40, 44, 52, 56, 64, 88,
  100, 110px appear only on the website and changelog pages. Superseded in
  part (Dec 9, rev 11): 26px is now `--display-xs`; the rest appear only
  as clamp() endpoints, which the token scale treats as measured values,
  not declarations.
- **One-off structural dimensions** (rev 11 allowance): values a layout
  needs once, with no token and no scale behind them, stay as literals in
  site.css and connectors.css — grid `minmax()` minimums (120–300px),
  single-use flex bases (150–520px), single-use max-widths (460–800px),
  the collage's 132px offset and 170px picture, the 118px wall-box
  minimum, the 9px tile radius, and the 800px/799px media-query
  breakpoints (custom properties cannot reach a media condition). They are
  enumerated so the list is auditable; a new use of any of them is a
  signal to name a token.
- **Circular avatars:** 375 elements use `border-radius: 50%` (avatars,
  status dots) rather than the pill token; on non-square elements 999px and
  50% differ, so avatars keep 50%.
- **Uppercase-tracked 12px text at 0.88px letter-spacing** (232 uses) is
  the same style as `--tracking-label` on 12px text; use the token.
- **`2px outset` borders** on 25 elements are unstyled UA button outlines
  in email templates, not a design decision.
- **Dialog form width, stacked-form gaps and action-row order:** the
  prototypes draw 360px fields, eyeballed gaps and primary-left confirm
  rows; the Dec 10 2026 build-owner directive supersedes them in app code —
  see "Dialog forms and action rows" above. Screens conforming to the
  directive are not drift.

## Dialog forms and action rows

**Build-owner directive, Dec 10 2026 (todo_B9zKPdtC, owner's words in chat):
these three rules outrank the prototypes.** The prototypes draw 360px fields,
primary-left confirm rows and eyeballed gaps; where they disagree with this
section, this section wins. The design-fidelity sweep (woc_fidelity1) must not
flag a screen as prototype drift for conforming to these rules.

1. **Form controls span the dialog's full content width.** A `.pg-field`
   inside a `.pg-dialog` stretches to the dialog's inner width — Name,
   Description, selects, all of it. The narrow exception is explicit: pass
   the Field `narrow` prop (`.pg-field--narrow`) on a surface that genuinely
   needs the prototypes' 360px card width. Implemented in `dialog.css`
   (`.pg-dialog .pg-field:not(.pg-field--narrow)`).
2. **Stacked-form spacing is tokened, not eyeballed.** Three relationships,
   named in `tokens.css` pointing at the base scale — no parallel scale:
   - **Label to its control:** `--form-gap-label-control` (`--space-2`, 8px).
   - **Control to its helper text** (hint or error): `--form-gap-control-hint`
     (`--space-1h`, 6px) — helper text hugs its control.
   - **Group to group, and helper text to the next group heading:**
     `--form-gap-group` (`--space-6`, 24px). A group is a field plus its
     helper lines, or a titled block of them; the gap between two groups is
     the same 24px wherever it is measured from, so helper text never gains
     extra space after it.
3. **In every dialog and action row the primary action sits rightmost,**
   with cancel and secondary actions to its left. Callers pass the buttons in
   that DOM order, which is also the tab order — Cancel is reached first,
   exactly as the pre-directive rows tabbed. Action rows right-align:
   `.pg-dialog-actions` for dialogs and `.pg-draft-actions` for the draft
   card (which the prototypes drew left-aligned — superseded) set
   `justify-content: flex-end`, so a wrapped row keeps the primary on its
   line's right. The order lives in the caller, and the Storybook story
   `Components/Form dialog, full-width fields and the action-row rule`
   shows both rules together.

Adopted so far: the rename-workspace dialog, the settings page's rename
form, the flock update composer, the draft card's Edit/Take over/Approve
rows (AnswerArea), the design system's Confirm story. The pigeonhole
create/edit dialog adopts with its owning package (see docs/BUILD-NOTES.md).

