# Pigeon design system: extraction plan

Draft 2026-12-08, for build-owner review. Companion to `design/system/RUBRIC.md`. Everything below is cut live from the prototypes; nothing is invented. Counts cite the grep inventory of `class="pg-*"` across all eleven prototype files.

## Order of work

1. **Capture** — run the skill's `capture` over `design/prototypes/` (states are marked with `data-state` templates, so no states file is needed; phone states exist in the prototypes, so no `--phone` pass).
2. **Tokens** — write `design/system/tokens.css` from the shared `:root` block (identical in all eleven files, md5 `6dc42c95`): ~100 custom properties, two tiers (primitives as-is, semantic pointers for `--color-action`, `--space-row`, on-ink pairs).
3. **Fonts and assets** — copy `fonts.css` + `fonts/` (Bricolage Grotesque, Inter, JetBrains Mono, embedded in the prototypes), and the brand SVG; the prototypes draw no raster images.
4. **DESIGN-SYSTEM.md** — the rules of the look, each with its evidence count.
5. **patterns.json** — the things below, then `candidates` to catch what the plan missed.
6. **Extract, build, Storybook, compare** — per the skill; Storybook 10 with `@storybook/react-vite` (the repo has no framework yet, so the skill's default stands).
7. **Host and file in the library, then PR** — after the owner approves this plan.

## Components (primitives)

| id | name | props (values) | evidence |
| --- | --- | --- | --- |
| button | Button | `tone` (primary, secondary, quiet), `size` (md, lg), `disabled` | `pg-btn` ×1729; answer.html `inbox`, billing.html `billing-cancel` |
| chip | Chip | `tone` (neutral, violet, green, solid) | `pg-chip` ×2409; answer.html `inbox` rows |
| marker | Marker | `kind` (bug, billing, how-to, feature-request, urgent, needs-a-human, kind-words, shooed, custom) | `pg-marker` ×3070; answer.html sidebar + rows |
| text-input | Field | `state` (default, error), `label` (text) | `pg-input` ×103, `pg-field` ×88, `pg-field-error` ×6; tune.html `pigeonhole-new` |
| select | Select | — | `pg-select` ×6; tune.html |
| switch | Switch | `checked` (boolean) | `pg-switch` ×22; tune.html `ami` |
| segmented | Segmented | `selected` (index) | `pg-seg` ×32; answer.html |
| filter | Filter pill | `pressed` (boolean) | `pg-filter` ×250; answer.html `inbox` |
| dialog | Dialog | `title` (text), body slot, actions slot | `pg-dialog` ×57, `pg-scrim` ×81; billing.html `billing-cancel` |
| sheet | Sheet | `title` (text), body slot | `pg-phone-sheet` ×13, `pg-sheet-*`; answer.html `inbox-snooze-phone` |
| menu | Menu | items slot | `pg-menu` ×15, `pg-menu-item` ×286; tune.html `account-menu` |
| notice | Notice | `tone` (info, warning) | `pg-notice` ×26, `pg-banner` ×28; answer.html `inbox-limit-near` |
| toast | Toast | `text` (text) | `pg-toast` ×4; answer.html `inbox-sent-undo` |
| card | Card | `emphasis` (normal, strong, evidence) | `pg-card` ×720; billing.html |
| avatar | Avatar | `initials` (text), `hue` | `pg-av` ×366; answer.html sidebar |
| stat | Stat | `label` (text), `value` (text) | `pg-stat` ×88; billing.html |
| tile | Tile | `name` (text), `status` | `pg-tile` ×346; connect.html `connectors` |
| empty-state | Empty state | `title` (text), body slot | `pg-empty` ×8; answer.html `inbox-empty-queue` |
| link | Link | — | `pg-link` ×217 |
| skip-link | Skip link | `focus: true` sample | `pg-skip` ×198; every shell state |
| brand | Brand | — | `pg-brand` ×411, `pg-wordmark` ×247 |

## Patterns (made of components)

| id | name | parts | evidence |
| --- | --- | --- | --- |
| list-row | Conversation row | marker, chip, avatar | `pg-row` ×1492 + `pg-row-*`; answer.html `inbox` |
| queue | Conversation list | list-row, filter, empty-state | `pg-queue` ×66; answer.html `inbox`, `inbox-empty-queue` |
| message | Thread message | avatar, chip | `pg-msg` ×46; answer.html `inbox` conversation |
| composer | Reply composer | button, field, notice | `pg-composer` ×12, `pg-reply-bar` ×34; answer.html `inbox-draft` |
| draft-card | Ami draft | card, button, chip | `pg-draft` ×14; answer.html `inbox-draft` |
| ami-status | Ami status | — | `pg-ami-status` ×120; answer.html sidebar |
| side-item | Sidebar item | marker, stat | `pg-side-item` ×2774; every shell state |
| side-find | Sidebar find | — | `pg-side-find` ×198 |
| field-row | Labelled field row | field, switch, select | `pg-t-*` ×346; tune.html `ami` |
| person-row | Team member row | avatar, chip, menu | `pg-person-row` ×30; team.html `team` |
| steps | Progress steps | — | `pg-steps` ×12; first-run.html |
| banner | Page banner | — | `pg-banner` ×28; answer.html `inbox-limit-near` |
| email-frame | Email frame | — | emails.html, all 12 email states |
| widget-frame | Chat widget frame | — | `pg-widget` ×12; customer.html `chat-widget` |

## Layouts

| id | name | parts | evidence |
| --- | --- | --- | --- |
| app-shell | App shell | side-item, side-find, ami-status, avatar, brand, skip-link | `pg-shell` ×51, `pg-shell-side` ×51, `pg-phone-bar`/`pg-phone-dock` ×198; answer.html `inbox` + `inbox-phone` |
| site-frame | Public site frame | brand, link | visit.html `site-home` |
| email-page | Email page | email-frame | emails.html |
| widget-page | Widget page | widget-frame | customer.html `chat-widget` |

## Screens

All 57 screen ids the prototypes mark with `data-screens` get screen samples (each desktop id and its `-phone` twin), grouped by prototype area: inbox, flocks, connectors, team, billing, tune, first-run, customer, emails, visit, plus the app-error and app-not-found states. None excluded.

## What I am not doing

- No app code, data model or seed (task boundary); the app shell is built FROM these components by its own package.
- No loading states: the prototypes draw none; flagged in the rubric rather than invented.
- No dark theme, no shadows, no gradients, no icon-library icons (Q-1).
