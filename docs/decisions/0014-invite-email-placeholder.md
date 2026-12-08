# 0014: the invite card's email field shows a format placeholder

**Status:** accepted December 8, 2026, decided by build owner Ashley Tomblin via chat. Sibling to 0013; both are owner design rulings from today's chat.

**Context:** The Invite a colleague card in design/prototypes/team.html (section.team-invite) had an empty email input with no placeholder. The built screen matches the prototype, so the gap lives in the prototype, the source of truth. No design-system pattern or story composes this card, so there is no library copy to change in the same commit; the placeholder lands in the prototype alone.

**Decision:** The invite card's email input carries placeholder="colleague@birdseed.example". "Colleague" reuses the card's own heading word, and birdseed.example is the domain every address on that screen already uses, so the placeholder hints the format without inventing a person or adding new copy vocabulary.

**Consequences:** An empty invite field shows the format hint; a typed or prefilled address hides it, as placeholders do. The built team screen should carry the same placeholder when its package next touches that form; it stays outside the design-system boundaries of the branch carrying this record.

**Confirmation:** The prototype's empty invite inputs all carry the placeholder, checked by count across the six drawn states with an empty card.

**Revisit when:** The invite card grows helper text that already explains the format, making the placeholder redundant.
