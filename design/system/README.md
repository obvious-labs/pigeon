# Pigeon design system

Extracted from `design/prototypes/` (eleven click-throughs, 277 states) with
the prototype-to-design-system skill. The prototypes are the truth; the
acceptance criteria outrank them; this system describes both, it never
redesigns.

## What is here

| Path | What it is |
| --- | --- |
| `tokens.css` | Every color, type, radius, spacing, control and layout value. Component code uses these variables only. |
| `fonts.css`, `fonts/` | Bricolage Grotesque (display), Inter (body), JetBrains Mono (mono), with `@font-face` rules. |
| `assets/` | Brand and product art: pigeon mark, Ami mascot, connector logos. |
| `DESIGN-SYSTEM.md` | The rules of the look, each with its measured evidence, plus the drift list. |
| `RUBRIC.md` | The checks a new piece of UI must pass. |
| `DECISIONS.md` | Every new thing, merge and accepted exception, dated. |
| `PATTERNS.md` | Every component, pattern, layout and screen as text, with the exact words. |
| `STORYBOOK.md` | The contract: the stories each real component must have. |
| `reference/` | **Generated.** `reference/patterns.html` (everything rendered live) and `reference/patterns/` (each prototype's CSS, only for rendering the reference). Never edit; rerun the build from `ds-work/`. |
| `stories/reference/` | **Generated.** Reference stories, arranged by layer. Never edit; rerun the build. |
| `components/` | The real components, built once from the tokens, composed, with their own stories. |
| `patterns/`, `layouts/` | Real patterns and layouts composed from `components/` — owned by the pattern worker, not this extraction. |

## Order of authority

1. The acceptance criteria (`acceptance-criteria.md`).
2. The prototypes (`design/prototypes/`).
3. This system.

Where the system and a prototype differ, the prototype wins; record it as an
issue, don't fix it here. The build owner's words in chat outrank every file.

## How to build with it

Build each component once from the tokens. Give it the stories `STORYBOOK.md`
lists, typed props as TypeScript unions, `tags: ['autodocs']`, and its use,
rules and accessibility notes as the docs description. Compose every screen
from components inside the app shell — a screen never draws its own sidebar,
menu or header. Match the prototypes' layout and exact words.

Ownership note: this extraction owns everything except `patterns/` and
`layouts/`, which a second worker composes from the landed components and
rebases onto main to update.
