# Storybook contract

The real Storybook is arranged by layer, like the reference: `Foundations/` (generated from tokens.css), `Components/<Name>`, `Patterns/<Area>/<Name>`, `Layouts/<Name>` and `Screens/<Area>/<Name>`. Each title below gets stories with the same export names as its reference under `Reference/…`, showing the state in its caption with the exact words. `compare` checks every one against the prototype.

Every real story file:
- sets `component` to the real component and `tags: ['autodocs']`, so each one has a docs page;
- gives every prop listed below as `args`, typed as a TypeScript union (`tone: 'neutral' | 'warning'`) so React docgen makes its control, or with `argTypes` controls for its values, so a person can try each state;
- for a thing drawn on both widths (a menu, search or navigation), has its desktop and phone stories in one file: one component that adapts, not a phone copy;
- shows behavior, not only pictures: a thing whose look depends on focus, hover or opening (a skip link, a menu, a tooltip) has a story at rest and a `play` function that does what a person does (press Tab, open it) and checks the result, so the change itself is tested;
- shows a thing that only works in context in a small page frame (a skip link with the `<main id="main" tabindex="-1">` it jumps to; a toast with the page under it);
- puts the use, rules and accessibility notes below in `parameters.docs.description.component`.

Layouts are real components with a slot (`children`) for the page. The app shell is built first, before any screen, and every signed-in screen renders inside it: a `Screens/…` story is the real app shell, the real patterns and seed data, composed, never a page drawn without its frame. A page is done when its screen stories match.

Run `node ds.mjs compare <storybook-url> <work-dir>` to check the real stories, or `--prefix Reference` to check the reference.

Storybook setup: serve the reference CSS with `staticDirs: [{ from: '<path to design/system/patterns>', to: '/design-reference' }]` in `.storybook/main`. Phone samples set `parameters.viewport.defaultViewport` to `ds390` (390 x 844); add that viewport if the project uses the viewport addon.

## Components/Button

*component.* Every action. The plain filled style for the one main action on a screen, secondary for the rest, quiet for minor actions.

**Rules.** One filled (primary) button per screen. Destructive actions only inside a confirm dialog.

**When to use something else.** To go somewhere, use a link. For a choice that stays on or off, use a switch or a checkbox.

**Do**

- Start the label with a verb that says what happens: "Send reply", "Change card".
- Give a screen at most one filled (primary) button, for the action most people came to take.
- Keep the label the same before and after a click, and show progress on the button itself if the action takes time.

**Don't**

- Don't use vague labels such as "OK", "Submit" or "Click here".
- Don't disable a button without saying why nearby; prefer leaving it on and explaining what is missing when it is pressed.
- Don't put a destructive action in the primary style outside a confirmation.

**Accessibility.** A native button (or link styled as one) labelled by its words or aria-label; Enter and Space activate it; the focus ring comes from --focus-ring.

**Keyboard.** Enter and Space activate it. It is in the tab order and shows a visible focus ring.

**Roles and names.** A native <button>. An icon-only button needs an accessible name (aria-label). A toggle uses aria-pressed.

*Draft guidance: "When to use something else", Do, Don't, Keyboard and Roles are general guidance for a button (see Foundations, Sources), not yet confirmed for this product. The build owner confirms them, or writes this product's own "do" and "dont" in patterns.json.*

Props: `tone` (primary, secondary, quiet); `size` (md, lg, sm); `busy` (spinner, disabled, `aria-busy`, label unchanged).

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Filled` | Filled, the screen's one primary action | `tone: primary` | `answer.html#inbox` | 63×44 |
| `Secondary` | Secondary | `tone: secondary`, `size: md` | `answer.html#inbox` | 98×44 |
| `Quiet` | Quiet, inside a card | `tone: quiet` | `tune.html#ami` | 80×44 |
| `Large` | Large, for auth forms | `tone: primary`, `size: lg` | `first-run.html#sign-in` | 310×52 |
| `Small` | Small, in a card row | `tone: secondary`, `size: sm` | `tune.html#ami` | 62×44 |
| `Busy` | Busy, progress on the button itself | `tone: primary`, `busy: true` | criteria-driven (woc_er8) |  |

## Components/Chip

*component.* A short status in words, on rows, messages and cards.

**Rules.** Status is in words, never color alone. Sentence case.

**When to use something else.** To filter, use filter buttons. For a count, use a count. For an action, use a button.

**Do**

- Use one or two words, and the same words everywhere for the same state.
- Pair the color with the words, never the color alone.

**Don't**

- Don't make a chip look clickable unless it is.
- Don't invent a new color for every status: keep a small set of tones.

**Accessibility.** Plain text (or a link) read as one short phrase; color carries no meaning on its own.

**Keyboard.** Not focusable unless it is interactive.

**Roles and names.** Plain text. If it is the only place a status is said, make sure it is in the item's accessible name.

*Draft guidance: "When to use something else", Do, Don't, Keyboard and Roles are general guidance for a chip (see Foundations, Sources), not yet confirmed for this product. The build owner confirms them, or writes this product's own "do" and "dont" in patterns.json.*

Props: `tone` (neutral, violet, green, solid).

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Neutral` | Neutral | `tone: neutral` | `answer.html#inbox` | 89×24 |
| `Violet` | Violet, Ami is waiting for a person | `tone: violet` | `answer.html#inbox` | 87×24 |
| `Green` | Green, sent alone | `tone: green` | `answer.html#inbox` | 89×24 |
| `Solid` | Solid, handed to a person | `tone: solid` | `answer.html#inbox` | 82×24 |

## Components/Marker

*component.* The 10 px round dot that colors a pigeonhole, on sidebar items and conversation rows.

**Rules.** Each pigeonhole keeps one marker color everywhere it appears.

**When to use something else.** To filter, use filter buttons. For a count, use a count. For an action, use a button.

**Do**

- Use one or two words, and the same words everywhere for the same state.
- Pair the color with the words, never the color alone.

**Don't**

- Don't make a chip look clickable unless it is.
- Don't invent a new color for every status: keep a small set of tones.

**Accessibility.** aria-hidden decoration; the pigeonhole name carries the meaning.

**Keyboard.** Not focusable unless it is interactive.

**Roles and names.** Plain text. If it is the only place a status is said, make sure it is in the item's accessible name.

*Draft guidance: "When to use something else", Do, Don't, Keyboard and Roles are general guidance for a chip (see Foundations, Sources), not yet confirmed for this product. The build owner confirms them, or writes this product's own "do" and "dont" in patterns.json.*

Props: `kind` (bug, billing, how-to, feature-request, urgent, shooed).

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `OnInk` | In the sidebar, on ink | `kind: bug` | `tune.html#ami` | 10×10 |
| `OnRow` | On a conversation row | `kind: bug` | `answer.html#inbox` | 10×10 |

## Components/Field

*component.* A labelled text input, on forms and settings pages.

**Rules.** The label sits above the input. An error replaces the hint with one line that says what to do. Build-owner directive (Dec 10 2026): inside a dialog the field spans the dialog's full content width — the `narrow` prop (`.pg-field--narrow`) is the explicit opt-out; the stacked gaps are the `--form-gap-*` tokens.

**When to use something else.** When the answer is one of a few known options, use radios, a select or a segmented control.

**Do**

- Give every field a visible label above it, and hint text for the format only when it is needed.
- Size the field to the expected answer.
- Explain an error next to the field, say what to do, and keep what the person typed.

**Don't**

- Don't use placeholder text as the label.
- Don't validate while someone is still typing their first attempt.
- Don't ask for anything you don't need.

**Accessibility.** A real <label> for the input; the error is tied to the input with aria-describedby and announces with it.

**Keyboard.** Tab moves into the field; typing works as expected. Errors move focus to an error summary or the first wrong field on submit.

**Roles and names.** A <label for> tied to the input. Hint and error text joined with aria-describedby; aria-invalid when wrong.

*Draft guidance: "When to use something else", Do, Don't, Keyboard and Roles are general guidance for a text input (see Foundations, Sources), not yet confirmed for this product. The build owner confirms them, or writes this product's own "do" and "dont" in patterns.json.*

Props: `state` (default, error).

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Default` | Labelled text field | `state: default` | `connect.html#connector-manage-chat-widget` | 360×91 |
| `Error` | Field with an error | `state: error` | `tune.html#ami-rule-too-long` | 996×127 |

## Components/Select

*component.* Choosing one person or option from a short list.

**Rules.** Options are people or Pigeon settings, never raw IDs.

**When to use something else.** With few options, use radios or a segmented control, so every choice is visible.

**Do**

- Order options in a way people expect (alphabetical, by size, by date).
- Preselect only when one answer is very likely and safe.

**Don't**

- Don't hide a decision people must think about inside a select.
- Don't use a select for navigation.

**Accessibility.** A native select with a visible label; arrow keys move through options.

**Keyboard.** Arrow keys move through options; typing jumps to a match; Enter or Space opens and chooses; Escape closes.

**Roles and names.** A native <select>, or the APG combobox or listbox pattern with aria-expanded and aria-activedescendant.

*Draft guidance: "When to use something else", Do, Don't, Keyboard and Roles are general guidance for a select (see Foundations, Sources), not yet confirmed for this product. The build owner confirms them, or writes this product's own "do" and "dont" in patterns.json.*

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Default` | Choosing the pigeonhole owner |  | `tune.html#pigeonhole-edit` | 360×44 |

## Components/Switch

*component.* One setting that is on or off, such as Return flight or Pause Ami.

**Rules.** A switch changes something immediately; a row explains what it does.

**When to use something else.** When the change only applies after a Save, use a checkbox.

**Do**

- Label what is being switched, not the state: "Ami sends replies".
- Show the result right away.

**Don't**

- Don't use a switch inside a form that needs submitting.
- Don't rely on color alone to show on or off.

**Accessibility.** role="switch" with aria-checked; the row text labels it; Space toggles.

**Keyboard.** Space toggles it (Enter too, for a button-based switch).

**Roles and names.** role="switch" with aria-checked, or a native checkbox styled as a switch.

*Draft guidance: "When to use something else", Do, Don't, Keyboard and Roles are general guidance for a switch (see Foundations, Sources), not yet confirmed for this product. The build owner confirms them, or writes this product's own "do" and "dont" in patterns.json.*

Props: `checked` (boolean).

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `On` | On: Return flight armed | `checked: true` | `flock.html#flock` | 56×44 |
| `Off` | Off | `checked: false` | `flock.html#flock-return-flight-off` | 56×44 |

## Components/Segmented

*component.* Choosing between two or three visible options, such as how to connect Stripe.

**Rules.** Two or three options only; more belongs in a select.

**When to use something else.** To move between unrelated pages, use navigation. For settings, use radios.

**Do**

- Keep labels short and parallel.
- Show which one is chosen by more than color: weight, fill or an indicator.
- Keep one way to filter a list: if chips filter it, don't add a second filter control for the same thing.

**Don't**

- Don't wrap tabs onto two lines; scroll them or use fewer.
- Don't use tabs for steps people must do in order.

**Accessibility.** aria-pressed on each segment; the group is one labelled control.

**Keyboard.** Tabs: arrow keys move between tabs, Tab moves into the panel. Filter buttons: each is a toggle in the tab order.

**Roles and names.** Tabs: role="tablist", "tab" and "tabpanel" with aria-selected. Filters: buttons with aria-pressed inside a labeled group.

*Draft guidance: "When to use something else", Do, Don't, Keyboard and Roles are general guidance for a segmented (see Foundations, Sources), not yet confirmed for this product. The build owner confirms them, or writes this product's own "do" and "dont" in patterns.json.*

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Default` | Choosing how to connect |  | `connect.html#connector-permission-stripe` | 270×44 |

## Components/Filter pill

*component.* One queue filter above the conversation list.

**Rules.** Filters sit in one row above the list; the pressed one is the current filter.

**When to use something else.** To filter, use filter buttons. For a count, use a count. For an action, use a button.

**Do**

- Use one or two words, and the same words everywhere for the same state.
- Pair the color with the words, never the color alone.

**Don't**

- Don't make a chip look clickable unless it is.
- Don't invent a new color for every status: keep a small set of tones.

**Accessibility.** aria-pressed marks the active filter; each pill is a button with clear words.

**Keyboard.** Not focusable unless it is interactive.

**Roles and names.** Plain text. If it is the only place a status is said, make sure it is in the item's accessible name.

*Draft guidance: "When to use something else", Do, Don't, Keyboard and Roles are general guidance for a chip (see Foundations, Sources), not yet confirmed for this product. The build owner confirms them, or writes this product's own "do" and "dont" in patterns.json.*

Props: `pressed` (boolean).

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Pressed` | Pressed, the current filter | `pressed: true` | `answer.html#inbox` | 44×44 |
| `Unpressed` | Unpressed | `pressed: false` | `answer.html#inbox` | 54×44 |

## Components/Dialog

*component.* A confirm, a form or Find, centered over the page.

**Rules.** Destructive actions live in a dialog that says what will happen. One filled button per dialog. Build-owner directive (Dec 10 2026, outranks the prototypes): form controls span the dialog's full content width (`Field narrow` opts out); stacked-form gaps are the `--form-gap-*` tokens (label→control 8px, control→helper 6px, group→group 24px); the primary action sits rightmost in the action row, cancel/secondary to its left, passed in that DOM order — tab order unchanged.

**When to use something else.** For long forms, use a page. For information that doesn't block, use a notice or a toast. On a phone, a sheet often fits better.

**Do**

- Title it with the question or the task: "Cancel your plan?".
- Say the consequence plainly, and label buttons with the action: "Cancel plan" and "Keep plan".
- Return focus to what opened it when it closes.

**Don't**

- Don't open a dialog from a dialog.
- Don't use "Yes" and "No" as button labels.

**Accessibility.** role="dialog" with a title; focus moves in on open and returns on close; Escape closes.

**Keyboard.** Focus moves inside on open and stays trapped there; Escape closes it (except an alertdialog that needs a decision); Tab cycles through its controls.

**Roles and names.** role="dialog" (or "alertdialog" for confirmations) with aria-modal="true" and aria-labelledby the title.

*Draft guidance: "When to use something else", Do, Don't, Keyboard and Roles are general guidance for a dialog (see Foundations, Sources), not yet confirmed for this product. The build owner confirms them, or writes this product's own "do" and "dont" in patterns.json.*

Built from: Button (seen in the samples). Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Confirm` | Confirm cancel, with the destructive action |  | `billing.html#billing-cancel` (action order per the Dec 10 directive) | 520×237 |
| `PhoneFind` | Find on the phone |  | `answer.html#find-phone` | 390×94 (phone) |
| `FormDialog` | Form dialog, full-width fields and the action-row rule |  | build-owner directive, Dec 10 2026 | 520×content |

## Components/Sheet

*component.* A phone menu (snooze, move, pages) rising from the bottom.

**Rules.** Sheets are a phone pattern; the same actions sit in a dialog or menu on desktop.

**When to use something else.** For a decision that must be made, use a dialog. For a full task, use a page.

**Do**

- Give it a title and a visible close button.
- Let a tap on the dimmed page close it.

**Don't**

- Don't stack sheets.
- Don't put the only copy of important information in a sheet.

**Accessibility.** role="dialog" with a title and a labelled close button; focus is trapped while open.

**Keyboard.** As a dialog: focus moves in, Escape closes, focus returns to the trigger.

**Roles and names.** role="dialog" with aria-modal and aria-labelledby the title.

*Draft guidance: "When to use something else", Do, Don't, Keyboard and Roles are general guidance for a sheet (see Foundations, Sources), not yet confirmed for this product. The build owner confirms them, or writes this product's own "do" and "dont" in patterns.json.*

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Snooze` | Snooze choices |  | `answer.html#inbox-snooze-phone` | 390×216 (phone) |

## Components/Menu

*component.* A short list of actions from a trigger, such as snooze or the account menu.

**Rules.** Items are verbs or places, with a sublabel only when it adds meaning.

**When to use something else.** For the main navigation, show it. For choosing a value, use a select. For one or two actions, show buttons.

**Do**

- Group items and order them by use; put destructive or sign-out items last.
- Keep the same items in the same order on every width: the phone menu and the desktop menu are one menu.
- Start each item with a verb, or name the page it opens.

**Don't**

- Don't hide actions people need often.
- Don't show a disabled item without saying why; leave it out or explain it.

**Accessibility.** The trigger has aria-haspopup="menu" and aria-expanded; arrow keys move, Escape closes.

**Keyboard.** Enter, Space or Arrow Down opens it; arrow keys move; Enter chooses; Escape closes and returns focus to the trigger.

**Roles and names.** The trigger has aria-haspopup and aria-expanded; the list is role="menu" with role="menuitem" items (or a plain list of links for navigation).

*Draft guidance: "When to use something else", Do, Don't, Keyboard and Roles are general guidance for a menu (see Foundations, Sources), not yet confirmed for this product. The build owner confirms them, or writes this product's own "do" and "dont" in patterns.json.*

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Account` | The account menu |  | `tune.html#account-menu` | 208×273 |
| `Snooze` | Snooze choices |  | `answer.html#inbox-snooze` | 220×168 |

## Components/MenuPopover

*component.* The trigger and its menu as one thing: it owns open and close, Escape, outside-click close, arrow-key navigation, focus return to the trigger on every close path, and edge flipping. On the phone (under 800px) a `sheet` menu opens as a titled bottom sheet instead.

**Rules.** Call sites pass the trigger and the items and wire none of the behavior themselves — no local open state, no Escape or outside-click listeners, no focus bookkeeping. A menu whose items would cross the viewport's lower edge opens upward (the account menu at the foot of the sidebar). Choosing an item closes the menu; the call site's `onClick` carries only the action.

**When to use something else.** For the main navigation, show it. For a dialog with form fields, use a Dialog. For one or two actions, show buttons.

**Do**

- Spread the trigger props the popover hands you onto your trigger element; add nothing else to it.
- Use `contentRole="region"` for a labeled panel of links (Find's matches); the field keeps the keystrokes.
- Use `contentRole="none"` for a composite sheet body that owns its own menu runs (the phone account Menu sheet).

**Don't**

- Don't keep a second copy of open/close, Escape, outside-click or focus-return code at a call site; if it is missing from the popover, add it there.
- Don't nest a menu inside a dialog; Escape closes the topmost surface only.

**Accessibility.** The trigger gets aria-expanded and aria-haspopup ("menu", or "dialog" for a phone sheet); focus moves to the first item on open (a region keeps it on the trigger) and returns to the trigger on every close path — Escape, outside click, item activation, unmount.

**Keyboard.** Enter, Space or Arrow Down opens it; arrow keys move, Home and End jump to the ends; Enter chooses; Tab closes; Escape closes and returns focus to the trigger.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Closed` | The trigger, menu not open |  | `answer.html#inbox-snooze` | — |
| `Open` | Open under its trigger |  | `answer.html#inbox-snooze` | — |
| `FlippedAbove` | Flipped above when the room below is short |  | `tune.html#account-menu` | — |
| `Region` | Region of links, Find's matches |  | `tune.html#side-find` | — |
| `SheetPhone` | Phone sheet, Snooze until (390 px) |  | `answer.html#inbox-snooze-phone` | 390×844 (phone) |
| `SheetGrabPhone` | Phone sheet with the grab handle, the Menu sheet (390 px) |  | `answer.html#bottom-menu-phone` | 390×844 (phone) |

## Components/Notice

*component.* A short message inside a page or card, such as a bad API key.

**Rules.** One line of what happened, one of what to do next.

**When to use something else.** To confirm a finished action, use a toast. For a field error, use the field's error.

**Do**

- Lead with what happened, then what to do, and give the action as a button or link.
- Match the tone to the stakes: warning only for real risk.

**Don't**

- Don't stack several notices; combine or prioritize.
- Don't rely on color or an icon alone to show the severity.

**Accessibility.** Read as one block; errors use a role that announces.

**Keyboard.** Its actions are in the normal tab order.

**Roles and names.** role="status" for information, role="alert" only for urgent problems that appear without the person asking.

*Draft guidance: "When to use something else", Do, Don't, Keyboard and Roles are general guidance for a notice (see Foundations, Sources), not yet confirmed for this product. The build owner confirms them, or writes this product's own "do" and "dont" in patterns.json.*

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Error` | Slack refused the connection |  | `connect.html#connector-slack-refused` | 1128×45 |

## Components/Banner

*component.* A page-wide message at the top of the content, such as a trial ending.

**Rules.** A banner names the state and gives one action; it never blocks the page.

**When to use something else.** To confirm a finished action, use a toast. For a field error, use the field's error.

**Do**

- Lead with what happened, then what to do, and give the action as a button or link.
- Match the tone to the stakes: warning only for real risk.

**Don't**

- Don't stack several notices; combine or prioritize.
- Don't rely on color or an icon alone to show the severity.

**Accessibility.** The first thing read after the page title; announced as a status.

**Keyboard.** Its actions are in the normal tab order.

**Roles and names.** role="status" for information, role="alert" only for urgent problems that appear without the person asking.

*Draft guidance: "When to use something else", Do, Don't, Keyboard and Roles are general guidance for a notice (see Foundations, Sources), not yet confirmed for this product. The build owner confirms them, or writes this product's own "do" and "dont" in patterns.json.*

Built from: Button (seen in the samples). Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `LimitNear` | Card added, drawn for billing |  | `billing.html#billing-card-added` | 1128×81 |
| `CountBanner` | The Fledgling conversation count banner |  | `billing.html#billing-fledgling` | 1128×81 |

## Components/Toast

*component.* Confirming a sent update, with Undo when it can be undone.

**Rules.** One sentence. If the action can be undone, Undo sits in the toast.

**When to use something else.** For errors, or anything people must read or act on, use a notice on the page.

**Do**

- Say what happened in a few words: "Reply sent".
- Offer Undo for actions that can be reversed.
- Leave it up long enough to read, and longer on hover or focus.

**Don't**

- Don't put the only way to do something in a toast.
- Don't show more than one at a time.

**Accessibility.** Announced politely; Undo is a real button.

**Keyboard.** Its action is reachable by keyboard without losing the person's place.

**Roles and names.** A polite live region (role="status") so screen readers announce it without moving focus.

*Draft guidance: "When to use something else", Do, Don't, Keyboard and Roles are general guidance for a toast (see Foundations, Sources), not yet confirmed for this product. The build owner confirms them, or writes this product's own "do" and "dont" in patterns.json.*

Built from: Button (seen in the samples). Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Sent` | Update sent |  | `flock.html#flock-update-sent` | 208×41 |
| `Undo` | Sent, with Undo |  | `tune.html#ami-rule-removed` | 332×65 |
| `Failure` | A send that did not go through | `tone: failure` | criteria-driven (woc_er8) |  |

The failure variant (`tone: "failure"`, woc_er8) draws the failure pill and still announces politely; for a failure people must read and act on, use the failure Notice on the page.

## Components/Card

*component.* A bordered surface grouping one thing: a message, a form section, a fact set.

**Rules.** No shadows, no gradients; a card separates with a border. On ink it switches to the on-ink palette.

**When to use something else.** For a long list of similar items, use rows. For grouping with no action or summary of its own, use spacing and a heading.

**Do**

- Give each card one clear purpose and title.
- If the whole card is clickable, make one link the target and keep other actions separate.

**Don't**

- Don't nest cards in cards.
- Don't put more than two actions on a card.

**Accessibility.** A section with a heading when it groups a topic.

**Keyboard.** One tab stop for the main link; secondary actions follow in order.

**Roles and names.** A heading for its title; a list of cards is a <ul> when order or count matters.

*Draft guidance: "When to use something else", Do, Don't, Keyboard and Roles are general guidance for a card (see Foundations, Sources), not yet confirmed for this product. The build owner confirms them, or writes this product's own "do" and "dont" in patterns.json.*

Built from: Button (seen in the samples), Chip (seen in the samples). Import them; don't restyle them here.

Props: `surface` (default, strong, wash, message, on-ink).

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Strong` | Strong, an emphasized section | `surface: strong` | `tune.html#ami` | 401×431 |
| `Wash` | Wash, a violet tinted section | `surface: wash` | `tune.html#ami` | 1128×278 |
| `Message` | Message card in the thread | `surface: message` | `answer.html#inbox` | 580×87 |
| `OnInk` | On ink | `surface: on-ink` | `billing.html#billing` | 301×230 |
| `Default` | Default | `surface: default` | `tune.html#ami` | 704×614 |

## Components/Avatar

*component.* A person's initials in a colored circle.

**Rules.** Initials, never photos. The color pair is set per person.

**When to use something else.** To identify someone, show their name; use an avatar alone only where the name is already on screen or in its accessible name.

**Do**

- Show initials when there is no photo, in a color that meets contrast.

**Don't**

- Don't make it the only target for opening a profile.

**Accessibility.** aria-hidden when the name is beside it; labelled with the name when alone.

**Keyboard.** Not focusable on its own.

**Roles and names.** Decorative (alt="") when the name is next to it; otherwise alt text with the name.

*Draft guidance: "When to use something else", Do, Don't, Keyboard and Roles are general guidance for a avatar (see Foundations, Sources), not yet confirmed for this product. The build owner confirms them, or writes this product's own "do" and "dont" in patterns.json.*

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Default` | In the conversation |  | `answer.html#inbox` | 32×32 |

## Components/Account trigger

*component.* The person and their role at the foot of the sidebar; opens the account menu.

**Rules.** Sits at the very foot of the sidebar, on ink.

**When to use something else.** For the main navigation, show it. For choosing a value, use a select. For one or two actions, show buttons.

**Do**

- Group items and order them by use; put destructive or sign-out items last.
- Keep the same items in the same order on every width: the phone menu and the desktop menu are one menu.
- Start each item with a verb, or name the page it opens.

**Don't**

- Don't hide actions people need often.
- Don't show a disabled item without saying why; leave it out or explain it.

**Accessibility.** aria-label with the name and "account menu"; aria-expanded when open.

**Keyboard.** Enter, Space or Arrow Down opens it; arrow keys move; Enter chooses; Escape closes and returns focus to the trigger.

**Roles and names.** The trigger has aria-haspopup and aria-expanded; the list is role="menu" with role="menuitem" items (or a plain list of links for navigation).

*Draft guidance: "When to use something else", Do, Don't, Keyboard and Roles are general guidance for a menu (see Foundations, Sources), not yet confirmed for this product. The build owner confirms them, or writes this product's own "do" and "dont" in patterns.json.*

Built from: Avatar (seen in the samples). Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Default` | Wren, on ink |  | `answer.html#inbox` | 208×52 |

## Components/Stat

*component.* One number and what it counts, in a row of stats.

**Rules.** The number is big; the label says what it counts, in words.

**When to use something else.** For trends, use a chart. For many numbers, use a table.

**Do**

- Say the unit and the period in words next to the number.
- Use the same number format everywhere.

**Don't**

- Don't show a number without what it counts.

**Accessibility.** Read as "38 answered alone today" from its parts.

**Keyboard.** Not focusable.

**Roles and names.** Number and label read together as one phrase.

*Draft guidance: "When to use something else", Do, Don't, Keyboard and Roles are general guidance for a stat (see Foundations, Sources), not yet confirmed for this product. The build owner confirms them, or writes this product's own "do" and "dont" in patterns.json.*

Props: `tone` (default, on-ink).

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `OnInk` | On ink | `tone: on-ink` | `tune.html#ami` | 270×119 |
| `Default` | Default | `tone: default` | `billing.html#billing` | 375×119 |

## Components/Tile

*component.* One connector or link, with its mark, name and one line.

**Rules.** The mark is the brand's own; the line says what the connector does.

**When to use something else.** For a long list of similar items, use rows. For grouping with no action or summary of its own, use spacing and a heading.

**Do**

- Give each card one clear purpose and title.
- If the whole card is clickable, make one link the target and keep other actions separate.

**Don't**

- Don't nest cards in cards.
- Don't put more than two actions on a card.

**Accessibility.** The name is the accessible name; state is in words.

**Keyboard.** One tab stop for the main link; secondary actions follow in order.

**Roles and names.** A heading for its title; a list of cards is a <ul> when order or count matters.

*Draft guidance: "When to use something else", Do, Don't, Keyboard and Roles are general guidance for a card (see Foundations, Sources), not yet confirmed for this product. The build owner confirms them, or writes this product's own "do" and "dont" in patterns.json.*

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Default` | A connected connector |  | `connect.html#connectors` | 102×44 |
| `Onboarding` | Choosing connectors in onboarding |  | `first-run.html#onboarding-connectors` | 181×64 |

## Components/Empty state

*component.* A queue or page with nothing in it.

**Rules.** Say what is empty in a sentence, then give the one next action.

**When to use something else.** For errors, say what went wrong and how to fix it instead.

**Do**

- Say why it is empty and what to do next, with one action.
- Tell apart "nothing yet", "all done" and "nothing matches".

**Don't**

- Don't leave a blank area.
- Don't blame the person.

**Accessibility.** A heading and a line; the action is a real button.

**Keyboard.** The next-step action is the first tab stop in the empty area.

**Roles and names.** Plain text with a heading; announce a new empty search result in a live region.

*Draft guidance: "When to use something else", Do, Don't, Keyboard and Roles are general guidance for a empty state (see Foundations, Sources), not yet confirmed for this product. The build owner confirms them, or writes this product's own "do" and "dont" in patterns.json.*

Built from: Button (seen in the samples). Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `QueueEmpty` | The queue is empty |  | `answer.html#inbox-empty-queue` | 320×157 |
| `NotFound` | A page that is not here |  | `answer.html#app-not-found` | 1064×217 |

## Components/ErrorState

*component.* The failure voice for a boundary or a page that did not come up.

**Rules.** The wording pattern fills the slots: what happened, whether anything was lost, and the one thing to do. The copy is the caller's.

**When to use something else.** For a failure beside a control, use the failure Notice. For a page-top failure with one action, use the failure Page banner. For the root boundary, use GlobalErrorState, the CSS-only copy in the same section.

**Do**

- Say what happened, whether anything was lost, and give the one action.
- Keep the failure calm: the prototype's app-error screen draws it like an empty state, in ink on ground.

**Don't**

- Don't blame the person or name internals; say what they can do next.
- Don't stack several ErrorStates; one failure per boundary.

**Accessibility.** role="alert" by default, so the failure announces without moving focus; pass role="status" for a quiet, inline failure.

**Keyboard.** Its action is a real button in the tab order.

**Roles and names.** A heading and a line; role="alert" unless the failure is quiet.

Built from: EmptyState (draws the same .pg-empty look, `answer.html#app-error`). Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `AppError` | The whole app failed, with its action | `titleAs: h1` | `answer.html#app-error` | 1064×217 |
| `Boundary` | A pane failed, the page goes on |  | criteria-driven (woc_er2) |  |
| `RootBoundary` | The root boundary, drawn without the app | GlobalErrorState | criteria-driven (woc_er8) |  |

GlobalErrorState (`components/GlobalErrorState` + `components/global-error.css`) is the CSS-only copy for the root boundary (woc_er8): raw values, no tokens, no shell, no JS, so Next's global-error stays legible when everything it lives with has failed. The Foundations/Errors page shows every failure surface together.

## Components/Link

*component.* A violet in-text link.

**Rules.** Links say where they go; never "click here".

**When to use something else.** To change data or run an action, use a button.

**Do**

- Make the link text say where it goes, on its own: "Open Team", not "here".
- Say when a link leaves the product or opens a file, and in what format.

**Don't**

- Don't open a new tab without saying so.
- Don't style a link as a button unless it is the main way forward on the page.

**Accessibility.** Real <a> with an href; focus ring from --focus-ring.

**Keyboard.** Enter follows it. It is in the tab order and shows a visible focus ring.

**Roles and names.** A native <a href>. Mark the current page in navigation with aria-current="page".

*Draft guidance: "When to use something else", Do, Don't, Keyboard and Roles are general guidance for a link (see Foundations, Sources), not yet confirmed for this product. The build owner confirms them, or writes this product's own "do" and "dont" in patterns.json.*

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Default` | Help link in the conversation |  | `answer.html#inbox-pigeonhole` | 220×19 |

## Components/Skip link

*component.* The first focusable thing on every signed-in page.

**Rules.** Visible only on focus; jumps to the main content.

**When to use something else.** Nothing replaces it on a page with navigation. To jump within one long page, use in-page links to its headings instead.

**Do**

- Show it when it has focus.

**Don't**

- Don't hide it from keyboard users with display: none.

**Accessibility.** A real anchor to #main; focus:true sample shows its focus state.

**Keyboard.** First tab stop on the page; Enter moves focus to the main content.

**Roles and names.** A link to the main landmark's id; the main region can take focus (tabindex="-1").

*Draft guidance: "When to use something else", Do, Don't, Keyboard and Roles are general guidance for a skip link (see Foundations, Sources), not yet confirmed for this product. The build owner confirms them, or writes this product's own "do" and "dont" in patterns.json.*

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `FocusedAtRest` | At rest, nothing focused; its `play` presses Tab and checks it shows | | `answer.html#inbox` | 149×60 |
| `Focused` | On keyboard focus |  | `answer.html#inbox` | 149×60 |

## Components/Mascot

*component.* Ami, the Pigeon mascot — the illustration art, wherever a prototype draws her.

**Rules.** The perched variant keeps the illustration's own colors (first-run.html's rail bird, also shipped as `assets/ami-mascot.svg`); the badge variant draws with tokens (the tune prototype's header bird), preserving its recorded `var(--gray)` drift.

**When to use something else.** For the pigeon mark in a header or sidebar, use Brand. The mascot is illustration, not a logo or a button.

**Accessibility.** The perched variant is role="img" with the label "Ami, the Pigeon mascot"; the badge is decorative (aria-hidden), as the prototype draws it.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Perched` | Perched, in the onboarding rail |  | `first-run.html .pg-rail-art` | 200×167 |
| `Badge` | Badge, in the Ami page header | `variant: badge` | `tune.html` header | 72×72 |

## Components/Brand

*component.* The pigeon mark and wordmark, wherever Pigeon introduces itself.

**Rules.** The mark draws with ground/ink/orange tokens so it works on ink and on paper.

**When to use something else.** To filter, use filter buttons. For a count, use a count. For an action, use a button.

**Do**

- Use one or two words, and the same words everywhere for the same state.
- Pair the color with the words, never the color alone.

**Don't**

- Don't make a chip look clickable unless it is.
- Don't invent a new color for every status: keep a small set of tones.

**Accessibility.** Linked to the inbox with an aria-label; the mark is aria-hidden.

**Keyboard.** Not focusable unless it is interactive.

**Roles and names.** Plain text. If it is the only place a status is said, make sure it is in the item's accessible name.

*Draft guidance: "When to use something else", Do, Don't, Keyboard and Roles are general guidance for a chip (see Foundations, Sources), not yet confirmed for this product. The build owner confirms them, or writes this product's own "do" and "dont" in patterns.json.*

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `OnInk` | On ink, in the sidebar |  | `answer.html#inbox` | 208×44 |
| `OnPaper` | On paper, on the site |  | `visit.html#site-home` | 126×44 |

## Patterns/Inbox/Conversation row

*pattern.* One conversation in the queue.

**Rules.** Time in mono, subject bold, one-line snippet that truncates; the open row carries aria-current.

**When to use something else.** For a few rich items, use cards. For data to compare across columns, use a table.

**Do**

- Put the most important words first, and keep each row's structure the same.
- Show where the list ends, and what an empty list means with a next step.
- Show the selected or open row clearly, beyond color.

**Don't**

- Don't truncate the one thing people need to tell rows apart.
- Don't load more rows without saying so.

**Accessibility.** A link row with aria-label "name, time, subject"; aria-current on the open row.

**Keyboard.** Each row's main link is a tab stop, or arrow keys move through a grid with one tab stop.

**Roles and names.** A <ul> of links, or a table with headers; aria-current on the open row.

*Draft guidance: "When to use something else", Do, Don't, Keyboard and Roles are general guidance for a list row (see Foundations, Sources), not yet confirmed for this product. The build owner confirms them, or writes this product's own "do" and "dont" in patterns.json.*

Built from: Marker, Chip, Avatar. Import them; don't restyle them here.

Props: `state` (open, unread).

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Open` | The open row | `state: open` | `answer.html#inbox` | 320×123 |
| `Waiting` | A waiting row | `state: unread` | `answer.html#inbox` | 320×124 |
| `Phone` | Phone row | `state: open` | `answer.html#inbox-phone` | 389×123 (phone) |

## Patterns/Inbox/Conversation list

*pattern.* The list column: title, filters, rows, show more.

**Rules.** Filters in one row; rows truncate; Show more pages instead of scrolling forever.

**When to use something else.** For a few rich items, use cards. For data to compare across columns, use a table.

**Do**

- Put the most important words first, and keep each row's structure the same.
- Show where the list ends, and what an empty list means with a next step.
- Show the selected or open row clearly, beyond color.

**Don't**

- Don't truncate the one thing people need to tell rows apart.
- Don't load more rows without saying so.

**Accessibility.** A labelled list; the count is in words.

**Keyboard.** Each row's main link is a tab stop, or arrow keys move through a grid with one tab stop.

**Roles and names.** A <ul> of links, or a table with headers; aria-current on the open row.

*Draft guidance: "When to use something else", Do, Don't, Keyboard and Roles are general guidance for a list row (see Foundations, Sources), not yet confirmed for this product. The build owner confirms them, or writes this product's own "do" and "dont" in patterns.json.*

Built from: Conversation row, Filter pill, Empty state. Import them; don't restyle them here.

Props: `state` (filled, empty).

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Filled` | Filled | `state: filled` | `answer.html#inbox` | 321×1000 |
| `Empty` | Empty | `state: empty` | `answer.html#inbox-empty-queue` | 321×1000 |
| `Phone` | Phone list | `state: filled` | `answer.html#inbox-phone` | 390×6366 (phone) |

## Patterns/Inbox/Thread message

*pattern.* One message inside the conversation thread.

**Rules.** Who wrote it and when sit above the words; Ami's messages carry the violet treatment.

**When to use something else.** For a long list of similar items, use rows. For grouping with no action or summary of its own, use spacing and a heading.

**Do**

- Give each card one clear purpose and title.
- If the whole card is clickable, make one link the target and keep other actions separate.

**Don't**

- Don't nest cards in cards.
- Don't put more than two actions on a card.

**Accessibility.** Author and time are read before the body.

**Keyboard.** One tab stop for the main link; secondary actions follow in order.

**Roles and names.** A heading for its title; a list of cards is a <ul> when order or count matters.

*Draft guidance: "When to use something else", Do, Don't, Keyboard and Roles are general guidance for a card (see Foundations, Sources), not yet confirmed for this product. The build owner confirms them, or writes this product's own "do" and "dont" in patterns.json.*

Built from: Chip, Avatar. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Ami` | Ami's reply in the thread |  | `answer.html#inbox` | 520×111 |

## Patterns/Inbox/Composer

*pattern.* Writing a reply or a flock update.

**Rules.** Says who it sends as; one filled button to send.

**When to use something else.** When the answer is one of a few known options, use radios, a select or a segmented control.

**Do**

- Give every field a visible label above it, and hint text for the format only when it is needed.
- Size the field to the expected answer.
- Explain an error next to the field, say what to do, and keep what the person typed.

**Don't**

- Don't use placeholder text as the label.
- Don't validate while someone is still typing their first attempt.
- Don't ask for anything you don't need.

**Accessibility.** A labelled textarea; the send button states its action.

**Keyboard.** Tab moves into the field; typing works as expected. Errors move focus to an error summary or the first wrong field on submit.

**Roles and names.** A <label for> tied to the input. Hint and error text joined with aria-describedby; aria-invalid when wrong.

*Draft guidance: "When to use something else", Do, Don't, Keyboard and Roles are general guidance for a text input (see Foundations, Sources), not yet confirmed for this product. The build owner confirms them, or writes this product's own "do" and "dont" in patterns.json.*

Built from: Button, Field, Notice. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Reply` | Reply as Wren |  | `answer.html#inbox-take-over` | 580×297 |
| `Update` | Writing a flock update |  | `flock.html#flock-write-update` | 299×552 |

## Patterns/Inbox/Ami draft

*pattern.* A reply Ami drafted, waiting for approval.

**Rules.** Shows the confidence and the source; Approve and send is the one filled button.

**When to use something else.** For a long list of similar items, use rows. For grouping with no action or summary of its own, use spacing and a heading.

**Do**

- Give each card one clear purpose and title.
- If the whole card is clickable, make one link the target and keep other actions separate.

**Don't**

- Don't nest cards in cards.
- Don't put more than two actions on a card.

**Accessibility.** The confidence is in words, not color alone.

**Keyboard.** One tab stop for the main link; secondary actions follow in order.

**Roles and names.** A heading for its title; a list of cards is a <ul> when order or count matters.

*Draft guidance: "When to use something else", Do, Don't, Keyboard and Roles are general guidance for a card (see Foundations, Sources), not yet confirmed for this product. The build owner confirms them, or writes this product's own "do" and "dont" in patterns.json.*

Built from: Card, Button, Chip. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Default` | A draft with its confidence |  | `answer.html#inbox-draft` | 580×291 |
| `Phone` | Phone draft |  | `answer.html#inbox-draft-phone` | 358×377 (phone) |

## Patterns/App shell/Ami status

*pattern.* The live Ami line at the foot of the sidebar.

**Rules.** One bold status line and one line of what it did today.

**When to use something else.** To confirm a finished action, use a toast. For a field error, use the field's error.

**Do**

- Lead with what happened, then what to do, and give the action as a button or link.
- Match the tone to the stakes: warning only for real risk.

**Don't**

- Don't stack several notices; combine or prioritize.
- Don't rely on color or an icon alone to show the severity.

**Accessibility.** A status that updates politely.

**Keyboard.** Its actions are in the normal tab order.

**Roles and names.** role="status" for information, role="alert" only for urgent problems that appear without the person asking.

*Draft guidance: "When to use something else", Do, Don't, Keyboard and Roles are general guidance for a notice (see Foundations, Sources), not yet confirmed for this product. The build owner confirms them, or writes this product's own "do" and "dont" in patterns.json.*

Built from: Button (seen in the samples). Import them; don't restyle them here.

Props: `state` (working, paused).

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Working` | Working | `state: working` | `answer.html#inbox` | 208×85 |
| `Paused` | Paused | `state: paused` | `answer.html#inbox-ami-paused` | 208×137 |

## Patterns/App shell/Sidebar item

*pattern.* One view or pigeonhole in the sidebar.

**Rules.** Counts in mono; the current view carries aria-current; pigeonhole items carry their marker.

**When to use something else.** For actions on the current page, use buttons on the page.

**Do**

- Mark where the person is now.
- Use the same names in the navigation and in the page titles.
- On a phone, keep the most-used places one tap away.

**Don't**

- Don't change the order or names between pages or widths.
- Don't repeat on the page what the navigation already offers.

**Accessibility.** aria-label "name, count open"; aria-current="page" on the open view.

**Keyboard.** Tab reaches every item in order; a skip link comes first and jumps to the main content.

**Roles and names.** <nav> landmarks with distinct aria-labels; aria-current="page" on the current item.

*Draft guidance: "When to use something else", Do, Don't, Keyboard and Roles are general guidance for a navigation (see Foundations, Sources), not yet confirmed for this product. The build owner confirms them, or writes this product's own "do" and "dont" in patterns.json.*

Built from: Marker, Stat. Import them; don't restyle them here.

Props: `current` (boolean); `kind` (view, pigeonhole).

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Current` | The current view | `current: true`, `kind: view` | `answer.html#inbox` | 208×44 |
| `Pigeonhole` | A pigeonhole with its marker | `current: false`, `kind: pigeonhole` | `tune.html#ami` | 208×40 |

## Patterns/App shell/Sidebar find

*pattern.* Find at the top of the sidebar.

**Rules.** A search field, never a button that opens a page.

**When to use something else.** For narrowing a list already on screen by a few known values, use chips or a select. For going to a known page, use the navigation.

**Do**

- Say what it searches in the label or placeholder hint ("Find conversations"), and keep a visible or programmatic label.
- Run on Enter, keep the words in the box on the results, and offer a way to clear them.
- Show recent or suggested searches only when they help, and say plainly when nothing matches, with a next step.

**Don't**

- Don't give the phone a different search from the desktop: same scope, same results, arranged for the width.
- Don't hide the search box behind an icon on a desktop when search is a main way in.
- Don't clear what someone typed after a search with no results.

**Accessibility.** input type="search" with aria-label="Find".

**Keyboard.** A shortcut (such as / or Cmd+K) focuses it on a desktop. Enter runs it; Escape clears it or closes the Find sheet and returns focus to the trigger.

**Roles and names.** The form has role="search"; the input has a label (visible or aria-label) and type="search". Result counts are announced with a polite live region.

*Draft guidance: "When to use something else", Do, Don't, Keyboard and Roles are general guidance for a search (see Foundations, Sources), not yet confirmed for this product. The build owner confirms them, or writes this product's own "do" and "dont" in patterns.json.*

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Default` | Empty find field |  | `answer.html#inbox` | 208×40 |

## Patterns/Settings/Setting row

*pattern.* One labelled setting with its control, on Ami and settings pages.

**Rules.** The label names the setting; the control sits right or below; a sublabel explains in one line.

**When to use something else.** When the answer is one of a few known options, use radios, a select or a segmented control.

**Do**

- Give every field a visible label above it, and hint text for the format only when it is needed.
- Size the field to the expected answer.
- Explain an error next to the field, say what to do, and keep what the person typed.

**Don't**

- Don't use placeholder text as the label.
- Don't validate while someone is still typing their first attempt.
- Don't ask for anything you don't need.

**Accessibility.** The row text labels the control.

**Keyboard.** Tab moves into the field; typing works as expected. Errors move focus to an error summary or the first wrong field on submit.

**Roles and names.** A <label for> tied to the input. Hint and error text joined with aria-describedby; aria-invalid when wrong.

*Draft guidance: "When to use something else", Do, Don't, Keyboard and Roles are general guidance for a text input (see Foundations, Sources), not yet confirmed for this product. The build owner confirms them, or writes this product's own "do" and "dont" in patterns.json.*

Built from: Field, Switch, Button. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Autonomy` | Autonomy pills for one pigeonhole |  | `tune.html#ami` | 359×65 |

## Patterns/Team/Person row

*pattern.* One teammate on the team page.

**Rules.** Initials avatar, name, role; their state in words.

**When to use something else.** For a few rich items, use cards. For data to compare across columns, use a table.

**Do**

- Put the most important words first, and keep each row's structure the same.
- Show where the list ends, and what an empty list means with a next step.
- Show the selected or open row clearly, beyond color.

**Don't**

- Don't truncate the one thing people need to tell rows apart.
- Don't load more rows without saying so.

**Accessibility.** Read as "name, role, state".

**Keyboard.** Each row's main link is a tab stop, or arrow keys move through a grid with one tab stop.

**Roles and names.** A <ul> of links, or a table with headers; aria-current on the open row.

*Draft guidance: "When to use something else", Do, Don't, Keyboard and Roles are general guidance for a list row (see Foundations, Sources), not yet confirmed for this product. The build owner confirms them, or writes this product's own "do" and "dont" in patterns.json.*

Built from: Avatar, Chip. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Default` | A teammate row |  | `team.html#team` | 746×70 |

## Patterns/Flocks/Steps

*pattern.* The timeline of what happened in a flock.

**Rules.** Each step: when, then what, shortest first.

**When to use something else.** To confirm a finished action, use a toast. For a field error, use the field's error.

**Do**

- Lead with what happened, then what to do, and give the action as a button or link.
- Match the tone to the stakes: warning only for real risk.

**Don't**

- Don't stack several notices; combine or prioritize.
- Don't rely on color or an icon alone to show the severity.

**Accessibility.** An ordered list; times are read as words.

**Keyboard.** Its actions are in the normal tab order.

**Roles and names.** role="status" for information, role="alert" only for urgent problems that appear without the person asking.

*Draft guidance: "When to use something else", Do, Don't, Keyboard and Roles are general guidance for a notice (see Foundations, Sources), not yet confirmed for this product. The build owner confirms them, or writes this product's own "do" and "dont" in patterns.json.*

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Default` | A flock's timeline |  | `flock.html#flock` | 299×245 |

## Patterns/Inbox/Page banner

*pattern.* The banner row at the top of a page's content.

**Rules.** Full width of the content column; one action at most.

**When to use something else.** To confirm a finished action, use a toast. For a field error, use the field's error.

**Do**

- Lead with what happened, then what to do, and give the action as a button or link.
- Match the tone to the stakes: warning only for real risk.

**Don't**

- Don't stack several notices; combine or prioritize.
- Don't rely on color or an icon alone to show the severity.

**Accessibility.** Announced as a status before the content.

**Keyboard.** Its actions are in the normal tab order.

**Roles and names.** role="status" for information, role="alert" only for urgent problems that appear without the person asking.

*Draft guidance: "When to use something else", Do, Don't, Keyboard and Roles are general guidance for a notice (see Foundations, Sources), not yet confirmed for this product. The build owner confirms them, or writes this product's own "do" and "dont" in patterns.json.*

Built from: Banner, Button. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Default` | Card added, with its action |  | `billing.html#billing-card-added` | 1128×81 |

## Patterns/Emails/Email

*pattern.* The envelope and card every Pigeon email is drawn in.

**Rules.** Envelope header states From and To; the card holds the words.

**When to use something else.** For a long list of similar items, use rows. For grouping with no action or summary of its own, use spacing and a heading.

**Do**

- Give each card one clear purpose and title.
- If the whole card is clickable, make one link the target and keep other actions separate.

**Don't**

- Don't nest cards in cards.
- Don't put more than two actions on a card.

**Accessibility.** Heading first; links are real links.

**Keyboard.** One tab stop for the main link; secondary actions follow in order.

**Roles and names.** A heading for its title; a list of cards is a <ul> when order or count matters.

*Draft guidance: "When to use something else", Do, Don't, Keyboard and Roles are general guidance for a card (see Foundations, Sources), not yet confirmed for this product. The build owner confirms them, or writes this product's own "do" and "dont" in patterns.json.*

Built from: Button (seen in the samples), Chip (seen in the samples). Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `SignIn` | The sign-in email |  | `emails.html#email-sign-in` | 560×479 |
| `Receipt` | A receipt |  | `emails.html#email-receipt` | 560×814 |

## Patterns/Chat widget/Chat widget

*pattern.* The customer-facing chat window on Bird Seed.

**Rules.** Says "A person is on the way" when a human takes over; starters are real questions.

**When to use something else.** For long forms, use a page. For information that doesn't block, use a notice or a toast. On a phone, a sheet often fits better.

**Do**

- Title it with the question or the task: "Cancel your plan?".
- Say the consequence plainly, and label buttons with the action: "Cancel plan" and "Keep plan".
- Return focus to what opened it when it closes.

**Don't**

- Don't open a dialog from a dialog.
- Don't use "Yes" and "No" as button labels.

**Accessibility.** A labelled dialog with a close button; messages read oldest first.

**Keyboard.** Focus moves inside on open and stays trapped there; Escape closes it (except an alertdialog that needs a decision); Tab cycles through its controls.

**Roles and names.** role="dialog" (or "alertdialog" for confirmations) with aria-modal="true" and aria-labelledby the title.

*Draft guidance: "When to use something else", Do, Don't, Keyboard and Roles are general guidance for a dialog (see Foundations, Sources), not yet confirmed for this product. The build owner confirms them, or writes this product's own "do" and "dont" in patterns.json.*

Built from: Avatar, Button, Field. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Default` | Offering help |  | `customer.html#chat-widget` | 400×640 |
| `Conversation` | In conversation |  | `customer.html#chat-widget-conversation` | 400×640 |

## Layouts/App shell

*layout.* The frame every signed-in page sits in: ink sidebar, resizable columns, phone bar and dock.

**Rules.** Every signed-in screen renders inside it; a screen never draws its own sidebar, menu or header.

**When to use something else.** For something outside the product, such as an email or a printable receipt, use a plain document layout instead.

**Do**

- Keep the frame identical across pages so people always know where they are.
- Give the main content a <main> landmark and a skip link to it.
- Collapse to a phone pattern (top bar, dock, sheets) at one breakpoint, with the same destinations.

**Don't**

- Don't let a page restyle the frame.
- Don't show two controls for the same thing at one width.

**Accessibility.** Skip link first, then landmarks: nav Views, nav Pigeonholes, main #main.

**Keyboard.** The skip link, then the navigation, then the page, in that order.

**Roles and names.** Landmarks: header or banner, nav (labeled), main, and contentinfo where used.

*Draft guidance: "When to use something else", Do, Don't, Keyboard and Roles are general guidance for a page frame (see Foundations, Sources), not yet confirmed for this product. The build owner confirms them, or writes this product's own "do" and "dont" in patterns.json.*

Built from: Skip link, Brand, Sidebar find, Sidebar item, Ami status, Account trigger, Avatar. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Desktop, the inbox inside the shell |  | `answer.html#inbox` | 1440×1000 |
| `Phone` | Phone, with bar and dock |  | `answer.html#inbox-phone` | 390×844 (phone) |

## Layouts/Site frame

*layout.* The public website frame: header, sections, footer.

**Rules.** Marketing copy only; sign-in links back to the app.

**When to use something else.** For something outside the product, such as an email or a printable receipt, use a plain document layout instead.

**Do**

- Keep the frame identical across pages so people always know where they are.
- Give the main content a <main> landmark and a skip link to it.
- Collapse to a phone pattern (top bar, dock, sheets) at one breakpoint, with the same destinations.

**Don't**

- Don't let a page restyle the frame.
- Don't show two controls for the same thing at one width.

**Accessibility.** A real header and footer; headings in order.

**Keyboard.** The skip link, then the navigation, then the page, in that order.

**Roles and names.** Landmarks: header or banner, nav (labeled), main, and contentinfo where used.

*Draft guidance: "When to use something else", Do, Don't, Keyboard and Roles are general guidance for a page frame (see Foundations, Sources), not yet confirmed for this product. The build owner confirms them, or writes this product's own "do" and "dont" in patterns.json.*

Built from: Brand, Link. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | The home page inside the site frame |  | `visit.html#site-home` | 1384×726 |
| `Phone` | Phone |  | `visit.html#site-home-phone` | 390×844 (phone) |

## Layouts/Email page

*layout.* The page frame for transactional email previews.

**Rules.** Centered card on paper; nothing interactive beyond links.

**When to use something else.** For something outside the product, such as an email or a printable receipt, use a plain document layout instead.

**Do**

- Keep the frame identical across pages so people always know where they are.
- Give the main content a <main> landmark and a skip link to it.
- Collapse to a phone pattern (top bar, dock, sheets) at one breakpoint, with the same destinations.

**Don't**

- Don't let a page restyle the frame.
- Don't show two controls for the same thing at one width.

**Accessibility.** One h1, the email subject.

**Keyboard.** The skip link, then the navigation, then the page, in that order.

**Roles and names.** Landmarks: header or banner, nav (labeled), main, and contentinfo where used.

*Draft guidance: "When to use something else", Do, Don't, Keyboard and Roles are general guidance for a page frame (see Foundations, Sources), not yet confirmed for this product. The build owner confirms them, or writes this product's own "do" and "dont" in patterns.json.*

Built from: Email. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | The email page |  | `emails.html#email-sign-in` | 1440×1000 |
| `Phone` | Phone |  | `emails.html#email-sign-in-phone` | 390×844 (phone) |

## Layouts/Widget page

*layout.* The customer-side page holding the chat widget.

**Rules.** The widget floats over the demo site; the page exists to host it.

**When to use something else.** For something outside the product, such as an email or a printable receipt, use a plain document layout instead.

**Do**

- Keep the frame identical across pages so people always know where they are.
- Give the main content a <main> landmark and a skip link to it.
- Collapse to a phone pattern (top bar, dock, sheets) at one breakpoint, with the same destinations.

**Don't**

- Don't let a page restyle the frame.
- Don't show two controls for the same thing at one width.

**Accessibility.** The widget is the labelled dialog; the page behind is inert.

**Keyboard.** The skip link, then the navigation, then the page, in that order.

**Roles and names.** Landmarks: header or banner, nav (labeled), main, and contentinfo where used.

*Draft guidance: "When to use something else", Do, Don't, Keyboard and Roles are general guidance for a page frame (see Foundations, Sources), not yet confirmed for this product. The build owner confirms them, or writes this product's own "do" and "dont" in patterns.json.*

Built from: Chat widget. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Widget over the demo page |  | `customer.html#chat-widget` | 400×640 |
| `Phone` | Phone |  | `customer.html#chat-widget-phone` | 390×844 (phone) |

## Layouts/Sign-in frame

*layout.* The frame for sign-in, sent-link and expired-link pages, and invite acceptance.

**Rules.** A centered brand and card on paper; nothing competes with the one action.

**When to use something else.** For something outside the product, such as an email or a printable receipt, use a plain document layout instead.

**Do**

- Keep the frame identical across pages so people always know where they are.
- Give the main content a <main> landmark and a skip link to it.
- Collapse to a phone pattern (top bar, dock, sheets) at one breakpoint, with the same destinations.

**Don't**

- Don't let a page restyle the frame.
- Don't show two controls for the same thing at one width.

**Accessibility.** One h1; the form is labelled; errors announce.

**Keyboard.** The skip link, then the navigation, then the page, in that order.

**Roles and names.** Landmarks: header or banner, nav (labeled), main, and contentinfo where used.

*Draft guidance: "When to use something else", Do, Don't, Keyboard and Roles are general guidance for a page frame (see Foundations, Sources), not yet confirmed for this product. The build owner confirms them, or writes this product's own "do" and "dont" in patterns.json.*

Built from: Brand, Field, Button. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Sign in to Pigeon |  | `first-run.html#sign-in` | 1440×1000 |
| `InviteForm` | Accepting an invite |  | `team.html#invite-accept` | 1440×1000 |

## Layouts/Onboarding frame

*layout.* The wizard frame for first-run onboarding: rail with steps, step content.

**Rules.** The rail shows where you are; one question per step.

**When to use something else.** For something outside the product, such as an email or a printable receipt, use a plain document layout instead.

**Do**

- Keep the frame identical across pages so people always know where they are.
- Give the main content a <main> landmark and a skip link to it.
- Collapse to a phone pattern (top bar, dock, sheets) at one breakpoint, with the same destinations.

**Don't**

- Don't let a page restyle the frame.
- Don't show two controls for the same thing at one width.

**Accessibility.** Steps are a labelled list; the current step is aria-current.

**Keyboard.** The skip link, then the navigation, then the page, in that order.

**Roles and names.** Landmarks: header or banner, nav (labeled), main, and contentinfo where used.

*Draft guidance: "When to use something else", Do, Don't, Keyboard and Roles are general guidance for a page frame (see Foundations, Sources), not yet confirmed for this product. The build owner confirms them, or writes this product's own "do" and "dont" in patterns.json.*

Built from: Brand, Field, Button. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Wizard` | The wizard around a step |  | `first-run.html#onboarding-address` | 1440×1000 |

## Screens/Settings/account-menu

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | the sidebar's account menu |  | `tune.html#account-menu` | 1440×1000 |

## Screens/Settings/ami

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | /ami |  | `tune.html#ami` | 1440×1000 |
| `Phone` | /ami (390 px) |  | `tune.html#ami-phone` | 390×844 (phone) |

## Screens/Settings/ami-paused

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Ami paused, the switch off and Resume Ami, drawn for dec7 |  | `tune.html#ami-paused` | 1440×1000 |
| `Phone` | Ami paused, the switch off and Resume Ami, drawn for dec7 (390 px) |  | `tune.html#ami-paused-phone` | 390×844 (phone) |

## Screens/Settings/ami-rule-added

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | House rules, "Never offer a discount." added, drawn for dec7 |  | `tune.html#ami-rule-added` | 1440×1000 |
| `Phone` | House rules, "Never offer a discount." added, drawn for dec7 (390 px) |  | `tune.html#ami-rule-added-phone` | 390×844 (phone) |

## Screens/Settings/ami-rule-removed

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | House rules, a rule removed with Undo, drawn for dec7 |  | `tune.html#ami-rule-removed` | 1440×1000 |
| `Phone` | House rules, a rule removed with Undo, drawn for dec7 (390 px) |  | `tune.html#ami-rule-removed-phone` | 390×844 (phone) |

## Screens/Settings/ami-rule-too-long

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | House rules, a rule over 200 characters refused, drawn for dec7 |  | `tune.html#ami-rule-too-long` | 1440×1000 |
| `Phone` | House rules, a rule over 200 characters refused, drawn for dec7 (390 px) |  | `tune.html#ami-rule-too-long-phone` | 390×844 (phone) |

## Screens/Inbox/app-error

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | "Something went wrong on our side", Refresh, drawn for dec7 |  | `answer.html#app-error` | 1440×1000 |
| `Phone` | "Something went wrong on our side", Refresh, drawn for dec7 (390 px) |  | `answer.html#app-error-phone` | 390×844 (phone) |

## Screens/Inbox/app-not-found

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | signed in, "That page isn't here" with Back to the inbox, drawn for dec7 |  | `answer.html#app-not-found` | 1440×1000 |
| `Phone` | signed in, "That page isn't here" with Back to the inbox, drawn for dec7 (390 px) |  | `answer.html#app-not-found-phone` | 390×844 (phone) |

## Screens/Billing/billing

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | /billing, Bird Seed on Flock, as Wren |  | `billing.html#billing` | 1440×1000 |
| `Phone` | /billing, Bird Seed on Flock, as Wren (390 px) |  | `billing.html#billing-phone` | 390×844 (phone) |

## Screens/Billing/billing-cancel

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | "Cancel Flock?", the confirmation |  | `billing.html#billing-cancel` | 1440×1000 |
| `Phone` | "Cancel Flock?", the confirmation (390 px) |  | `billing.html#billing-cancel-phone` | 390×844 (phone) |

## Screens/Billing/billing-cancelled

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Flock cancelled, running until December 18 |  | `billing.html#billing-cancelled` | 1440×1000 |
| `Phone` | Flock cancelled, running until December 18 (390 px) |  | `billing.html#billing-cancelled-phone` | 390×844 (phone) |

## Screens/Billing/billing-cancelled-ended

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | December 19, Flock ended and Bird Seed is on Fledgling, as Wren, drawn for dec7 |  | `billing.html#billing-cancelled-ended` | 1440×1000 |
| `Phone` | December 19, Flock ended and Bird Seed is on Fledgling, as Wren, drawn for dec7 (390 px) |  | `billing.html#billing-cancelled-ended-phone` | 390×844 (phone) |

## Screens/Billing/billing-card-added

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | back from the payment provider during the trial, card added, drawn for dec7 |  | `billing.html#billing-card-added` | 1440×1000 |
| `Phone` | back from the payment provider during the trial, card added, drawn for dec7 (390 px) |  | `billing.html#billing-card-added-phone` | 390×844 (phone) |

## Screens/Billing/billing-card-changed

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | back from the payment provider with a new card, drawn for dec7 |  | `billing.html#billing-card-changed` | 1440×1000 |
| `Phone` | back from the payment provider with a new card, drawn for dec7 (390 px) |  | `billing.html#billing-card-changed-phone` | 390×844 (phone) |

## Screens/Billing/billing-fledgling

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | a new workspace on Fledgling, 84 of 100 conversations used |  | `billing.html#billing-fledgling` | 1440×1000 |
| `Phone` | a new workspace on Fledgling (390 px) |  | `billing.html#billing-fledgling-phone` | 390×844 (phone) |

## Screens/Billing/billing-past-due

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | the last payment didn't go through |  | `billing.html#billing-past-due` | 1440×1000 |
| `Phone` | the last payment didn't go through (390 px) |  | `billing.html#billing-past-due-phone` | 390×844 (phone) |

## Screens/Billing/billing-payment-fixed

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | card updated after a declined payment, and the payment went through, drawn for dec7 |  | `billing.html#billing-payment-fixed` | 1440×1000 |
| `Phone` | card updated after a declined payment, and the payment went through, drawn for dec7 (390 p |  | `billing.html#billing-payment-fixed-phone` | 390×844 (phone) |

## Screens/Billing/billing-receipt

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | the November 18 invoice opened as a receipt, drawn for dec7 |  | `billing.html#billing-receipt` | 1440×1000 |
| `Phone` | the November 18 invoice opened as a receipt, drawn for dec7 (390 px) |  | `billing.html#billing-receipt-phone` | 390×844 (phone) |

## Screens/Billing/billing-seat-added

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Kwame joined, so Flock is 6 seats from the next payment, drawn for dec7 |  | `billing.html#billing-seat-added` | 1440×1000 |
| `Phone` | Kwame joined, so Flock is 6 seats from the next payment, drawn for dec7 (390 px) |  | `billing.html#billing-seat-added-phone` | 390×844 (phone) |

## Screens/Billing/billing-teammate

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Kwame's view, Wren manages billing |  | `billing.html#billing-teammate` | 1440×1000 |
| `Phone` | Kwame's view, Wren manages billing (390 px) |  | `billing.html#billing-teammate-phone` | 390×844 (phone) |

## Screens/Billing/billing-trial

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | the Flock trial, 9 days left |  | `billing.html#billing-trial` | 1440×1000 |
| `Phone` | the Flock trial, 9 days left (390 px) |  | `billing.html#billing-trial-phone` | 390×844 (phone) |

## Screens/Inbox/bottom-menu-phone

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Phone` | the Menu sheet (390 px) |  | `answer.html#bottom-menu-phone` | 390×844 (phone) |

## Screens/Chat widget/chat-widget

*screen.* 

Built from: Widget page. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | open and empty, the starter prompts and "Talk to a person" |  | `customer.html#chat-widget` | 1440×1000 |
| `Phone` | open and empty, the starter prompts and "Talk to a person" (390 px) |  | `customer.html#chat-widget-phone` | 390×844 (phone) |

## Screens/Chat widget/chat-widget-conversation

*screen.* 

Built from: Widget page. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | after a starter prompt, with Ami's answer |  | `customer.html#chat-widget-conversation` | 1440×1000 |
| `Phone` | after a starter prompt, with Ami's answer (390 px) |  | `customer.html#chat-widget-conversation-phone` | 390×844 (phone) |

## Screens/Chat widget/chat-widget-launcher

*screen.* 

Built from: Widget page. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | a customer's page with the snippet, the launcher closed |  | `customer.html#chat-widget-launcher` | 1440×1000 |
| `Phone` | a customer's page with the snippet, the launcher closed (390 px) |  | `customer.html#chat-widget-launcher-phone` | 390×844 (phone) |

## Screens/Chat widget/chat-widget-not-allowed

*screen.* 

Built from: Widget page. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | /widget from a site the team has not allowed |  | `customer.html#chat-widget-not-allowed` | 1440×1000 |
| `Phone` | /widget from a site the team has not allowed (390 px) |  | `customer.html#chat-widget-not-allowed-phone` | 390×844 (phone) |

## Screens/Chat widget/chat-widget-not-set-up

*screen.* 

Built from: Widget page. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | /widget with no key, "This chat is not set up" |  | `customer.html#chat-widget-not-set-up` | 1440×1000 |
| `Phone` | /widget with no key, "This chat is not set up" (390 px) |  | `customer.html#chat-widget-not-set-up-phone` | 390×844 (phone) |

## Screens/Chat widget/chat-widget-waiting

*screen.* 

Built from: Widget page. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | after "Talk to a person", waiting for a person |  | `customer.html#chat-widget-waiting` | 1440×1000 |
| `Phone` | after "Talk to a person", waiting for a person (390 px) |  | `customer.html#chat-widget-waiting-phone` | 390×844 (phone) |

## Screens/Connectors/connector-disconnect

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Gmail, what stops and what stays, drawn for dec7 |  | `connect.html#connector-disconnect` | 1440×1000 |
| `Phone` | Gmail, what stops and what stays, drawn for dec7 (390 px) |  | `connect.html#connector-disconnect-phone` | 390×844 (phone) |

## Screens/Connectors/connector-manage-chat-widget

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Chat widget |  | `connect.html#connector-manage-chat-widget` | 1440×1000 |
| `Phone` | Chat widget (390 px) |  | `connect.html#connector-manage-chat-widget-phone` | 390×844 (phone) |

## Screens/Connectors/connector-manage-github

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | GitHub |  | `connect.html#connector-manage-github` | 1440×1000 |
| `Phone` | GitHub (390 px) |  | `connect.html#connector-manage-github-phone` | 390×844 (phone) |

## Screens/Connectors/connector-manage-gmail

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Gmail |  | `connect.html#connector-manage-gmail` | 1440×1000 |
| `Phone` | Gmail (390 px) |  | `connect.html#connector-manage-gmail-phone` | 390×844 (phone) |

## Screens/Connectors/connector-manage-notion

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Notion |  | `connect.html#connector-manage-notion` | 1440×1000 |
| `Phone` | Notion (390 px) |  | `connect.html#connector-manage-notion-phone` | 390×844 (phone) |

## Screens/Connectors/connector-manage-slack

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Slack |  | `connect.html#connector-manage-slack` | 1440×1000 |
| `Phone` | Slack (390 px) |  | `connect.html#connector-manage-slack-phone` | 390×844 (phone) |

## Screens/Connectors/connector-manage-stripe

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Stripe |  | `connect.html#connector-manage-stripe` | 1440×1000 |
| `Phone` | Stripe (390 px) |  | `connect.html#connector-manage-stripe-phone` | 390×844 (phone) |

## Screens/Connectors/connector-permission-github

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | GitHub |  | `connect.html#connector-permission-github` | 1440×1000 |
| `Phone` | GitHub (390 px) |  | `connect.html#connector-permission-github-phone` | 390×844 (phone) |

## Screens/Connectors/connector-permission-stripe

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Stripe, "Paste a key" |  | `connect.html#connector-permission-stripe` | 1440×1000 |
| `Phone` | Stripe, "Paste a key" (390 px) |  | `connect.html#connector-permission-stripe-phone` | 390×844 (phone) |

## Screens/Connectors/connector-permission-stripe-bad-key

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Stripe, a secret key typed, the refusal line |  | `connect.html#connector-permission-stripe-bad-key` | 1440×1000 |
| `Phone` | Stripe, a secret key typed, the refusal line (390 px) |  | `connect.html#connector-permission-stripe-bad-key-phone` | 390×844 (phone) |

## Screens/Connectors/connector-site-added

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Chat widget, a second allowed site added, drawn for dec7 |  | `connect.html#connector-site-added` | 1440×1000 |
| `Phone` | Chat widget, a second allowed site added, drawn for dec7 (390 px) |  | `connect.html#connector-site-added-phone` | 390×844 (phone) |

## Screens/Connectors/connector-slack-refused

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | back from Slack after saying no, drawn for dec7 |  | `connect.html#connector-slack-refused` | 1440×1000 |
| `Phone` | back from Slack after saying no, drawn for dec7 (390 px) |  | `connect.html#connector-slack-refused-phone` | 390×844 (phone) |

## Screens/Connectors/connector-snippet-copied

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Chat widget, "Copy snippet" turned into "Copied", drawn for dec7 |  | `connect.html#connector-snippet-copied` | 1440×1000 |
| `Phone` | Chat widget, "Copy snippet" turned into "Copied", drawn for dec7 (390 px) |  | `connect.html#connector-snippet-copied-phone` | 390×844 (phone) |

## Screens/Connectors/connector-stripe-live

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Stripe, a live account refused, drawn for dec7 |  | `connect.html#connector-stripe-live` | 1440×1000 |
| `Phone` | Stripe, a live account refused, drawn for dec7 (390 px) |  | `connect.html#connector-stripe-live-phone` | 390×844 (phone) |

## Screens/Connectors/connectors

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | /connectors, 6 of 6 connected |  | `connect.html#connectors` | 1440×1000 |
| `Phone` | /connectors, 6 of 6 connected (390 px) |  | `connect.html#connectors-phone` | 390×844 (phone) |

## Screens/Connectors/connectors-needs-attention

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Stripe needs attention, 5 of 6 connected, drawn for dec7 |  | `connect.html#connectors-needs-attention` | 1440×1000 |
| `Phone` | Stripe needs attention, 5 of 6 connected, drawn for dec7 (390 px) |  | `connect.html#connectors-needs-attention-phone` | 390×844 (phone) |

## Screens/Connectors/connectors-one-off

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Gmail disconnected, 5 of 6 connected, drawn for dec7 |  | `connect.html#connectors-one-off` | 1440×1000 |
| `Phone` | Gmail disconnected, 5 of 6 connected, drawn for dec7 (390 px) |  | `connect.html#connectors-one-off-phone` | 390×844 (phone) |

## Screens/Chat widget/customer-help

*screen.* 

Built from: Widget page. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | /help/export-to-csv, with the chat launcher |  | `customer.html#customer-help` | 1440×1000 |
| `Phone` | /help/export-to-csv, with the chat launcher (390 px) |  | `customer.html#customer-help-phone` | 390×844 (phone) |

## Screens/Emails/email-ami-reply

*screen.* 

Built from: Email page. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7 |  | `emails.html#email-ami-reply` | 1440×1000 |
| `Phone` | Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7 (390 px) |  | `emails.html#email-ami-reply-phone` | 390×844 (phone) |

## Screens/Emails/email-chat-reply

*screen.* 

Built from: Email page. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7 |  | `emails.html#email-chat-reply` | 1440×1000 |
| `Phone` | Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7 (390 px) |  | `emails.html#email-chat-reply-phone` | 390×844 (phone) |

## Screens/Emails/email-flock-update

*screen.* 

Built from: Email page. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for de |  | `emails.html#email-flock-update` | 1440×1000 |
| `Phone` | Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for de |  | `emails.html#email-flock-update-phone` | 390×844 (phone) |

## Screens/Emails/email-holding-reply

*screen.* 

Built from: Email page. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Viktor Elmgren gets the holding reply naming Wren, drawn for dec7 |  | `emails.html#email-holding-reply` | 1440×1000 |
| `Phone` | Viktor Elmgren gets the holding reply naming Wren, drawn for dec7 (390 px) |  | `emails.html#email-holding-reply-phone` | 390×844 (phone) |

## Screens/Emails/email-invite

*screen.* 

Built from: Email page. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Wren invites new@birdseed.example to Bird Seed, drawn for dec7 |  | `emails.html#email-invite` | 1440×1000 |
| `Phone` | Wren invites new@birdseed.example to Bird Seed, drawn for dec7 (390 px) |  | `emails.html#email-invite-phone` | 390×844 (phone) |

## Screens/Emails/email-payment-failed

*screen.* 

Built from: Email page. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | "Your last payment didn't go through.", to Wren, drawn for dec7 |  | `emails.html#email-payment-failed` | 1440×1000 |
| `Phone` | "Your last payment didn't go through.", to Wren, drawn for dec7 (390 px) |  | `emails.html#email-payment-failed-phone` | 390×844 (phone) |

## Screens/Emails/email-person-reply

*screen.* 

Built from: Email page. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Wren's reply to Viktor, in the same thread, drawn for dec7 |  | `emails.html#email-person-reply` | 1440×1000 |
| `Phone` | Wren's reply to Viktor, in the same thread, drawn for dec7 (390 px) |  | `emails.html#email-person-reply-phone` | 390×844 (phone) |

## Screens/Emails/email-receipt

*screen.* 

Built from: Email page. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7 |  | `emails.html#email-receipt` | 1440×1000 |
| `Phone` | the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7 (390 px) |  | `emails.html#email-receipt-phone` | 390×844 (phone) |

## Screens/Emails/email-sign-in

*screen.* 

Built from: Email page. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | "Your sign-in link for Pigeon", to Wren, drawn for dec7 |  | `emails.html#email-sign-in` | 1440×1000 |
| `Phone` | "Your sign-in link for Pigeon", to Wren, drawn for dec7 (390 px) |  | `emails.html#email-sign-in-phone` | 390×844 (phone) |

## Screens/Emails/email-trial-ending

*screen.* 

Built from: Email page. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | to Wren, three days before the Flock trial ends with no card, drawn for dec7 |  | `emails.html#email-trial-ending` | 1440×1000 |
| `Phone` | to Wren, three days before the Flock trial ends with no card, drawn for dec7 (390 px) |  | `emails.html#email-trial-ending-phone` | 390×844 (phone) |

## Screens/Flocks/feedback

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | /feedback, a live screen with no pigeon-2 id |  | `flock.html#feedback` | 1440×1000 |
| `Phone` | /feedback, a live screen with no pigeon-2 id (390 px) |  | `flock.html#feedback-phone` | 390×844 (phone) |

## Screens/Flocks/feedback-new

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | the "New note" dialog, drawn for dec7 |  | `flock.html#feedback-new` | 1440×1000 |
| `Phone` | the "New note" dialog, drawn for dec7 (390 px) |  | `flock.html#feedback-new-phone` | 390×844 (phone) |

## Screens/Flocks/feedback-notes

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | /feedback, three notes from the team, newest first, drawn for dec7 |  | `flock.html#feedback-notes` | 1440×1000 |
| `Phone` | /feedback, three notes from the team, newest first, drawn for dec7 (390 px) |  | `flock.html#feedback-notes-phone` | 390×844 (phone) |

## Screens/Flocks/feedback-sent

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | /feedback after "Send note", the new note on top as Received, drawn for dec7 |  | `flock.html#feedback-sent` | 1440×1000 |
| `Phone` | /feedback after "Send note", the new note on top as Received, drawn for dec7 (390 px) |  | `flock.html#feedback-sent-phone` | 390×844 (phone) |

## Screens/Inbox/find-no-match-phone

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Phone` | no match, "No matches" (390 px) |  | `answer.html#find-no-match-phone` | 390×844 (phone) |

## Screens/Inbox/find-phone

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Phone` | the Find sheet, empty (390 px) |  | `answer.html#find-phone` | 390×844 (phone) |

## Screens/Inbox/find-results-phone

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Phone` | "charged" typed, the matches (390 px) |  | `answer.html#find-results-phone` | 390×844 (phone) |

## Screens/Flocks/flock

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | "Export to CSV fails on Safari", in the air, Return flight armed |  | `flock.html#flock` | 1440×1000 |
| `Phone` | "Export to CSV fails on Safari", in the air, Return flight armed (390 px) |  | `flock.html#flock-phone` | 390×844 (phone) |

## Screens/Flocks/flock-link-issue

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | the "Link an issue" dialog |  | `flock.html#flock-link-issue` | 1440×1000 |
| `Phone` | the "Link an issue" dialog (390 px) |  | `flock.html#flock-link-issue-phone` | 390×844 (phone) |

## Screens/Flocks/flock-link-issue-refused

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | the "Link an issue" dialog refusing an issue number GitHub does not know, drawn for dec7 |  | `flock.html#flock-link-issue-refused` | 1440×1000 |
| `Phone` | the "Link an issue" dialog refusing an issue number GitHub does not know, drawn for dec7 ( |  | `flock.html#flock-link-issue-refused-phone` | 390×844 (phone) |

## Screens/Flocks/flock-no-issue

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | "Dark mode, please", no linked issue |  | `flock.html#flock-no-issue` | 1440×1000 |
| `Phone` | "Dark mode, please", no linked issue (390 px) |  | `flock.html#flock-no-issue-phone` | 390×844 (phone) |

## Screens/Flocks/flock-return-flight-off

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | "Export to CSV fails on Safari", Return flight switched off, drawn for dec7 |  | `flock.html#flock-return-flight-off` | 1440×1000 |
| `Phone` | "Export to CSV fails on Safari", Return flight switched off, drawn for dec7 (390 px) |  | `flock.html#flock-return-flight-off-phone` | 390×844 (phone) |

## Screens/Flocks/flock-update-sent

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | "Export to CSV fails on Safari", "Update sent to 41 people.", drawn for dec7 |  | `flock.html#flock-update-sent` | 1440×1000 |
| `Phone` | "Export to CSV fails on Safari", "Update sent to 41 people.", drawn for dec7 (390 px) |  | `flock.html#flock-update-sent-phone` | 390×844 (phone) |

## Screens/Flocks/flock-write-update

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | "Export to CSV fails on Safari", "Write an update to all 41" open with the preview, drawn  |  | `flock.html#flock-write-update` | 1440×1000 |
| `Phone` | "Export to CSV fails on Safari", "Write an update to all 41" open with the preview, drawn  |  | `flock.html#flock-write-update-phone` | 390×844 (phone) |

## Screens/Flocks/flocks-hunch-dismissed

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | /flocks, the hunch dismissed with "Not related", drawn for dec7 |  | `flock.html#flocks-hunch-dismissed` | 1440×1000 |
| `Phone` | /flocks, the hunch dismissed with "Not related", drawn for dec7 (390 px) |  | `flock.html#flocks-hunch-dismissed-phone` | 390×844 (phone) |

## Screens/Flocks/flocks-hunch-made

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | /flocks, "Make it a flock" made "Can't paste images into invoices", drawn for dec7 |  | `flock.html#flocks-hunch-made` | 1440×1000 |
| `Phone` | /flocks, "Make it a flock" made "Can't paste images into invoices", drawn for dec7 (390 px |  | `flock.html#flocks-hunch-made-phone` | 390×844 (phone) |

## Screens/Flocks/flocks-list

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | /flocks |  | `flock.html#flocks-list` | 1440×1000 |
| `Phone` | /flocks (390 px) |  | `flock.html#flocks-list-phone` | 390×844 (phone) |

## Screens/Handoff/handoff

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | /inbox/needs-a-human, the first conversation open |  | `handoff.html#handoff` | 1440×1000 |
| `Phone` | /inbox/needs-a-human, the list alone (390 px) |  | `handoff.html#handoff-phone` | 390×844 (phone) |

## Screens/Handoff/handoff-ami-cant

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Ask Ami for a starting point while Ami is paused, the composer still works, drawn for dec7 |  | `handoff.html#handoff-ami-cant` | 1440×1000 |
| `Phone` | Ask Ami for a starting point while Ami is paused, the composer still works, drawn for dec7 |  | `handoff.html#handoff-ami-cant-phone` | 390×844 (phone) |

## Screens/Handoff/handoff-ami-start

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Ask Ami for a starting point pressed, Ami's draft in the composer to edit, drawn for dec7 |  | `handoff.html#handoff-ami-start` | 1440×1000 |
| `Phone` | Ask Ami for a starting point pressed, Ami's draft in the composer to edit, drawn for dec7  |  | `handoff.html#handoff-ami-start-phone` | 390×844 (phone) |

## Screens/Handoff/handoff-conversation

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | a Needs a human conversation open |  | `handoff.html#handoff-conversation` | 1440×1000 |
| `Phone` | a Needs a human conversation (390 px) |  | `handoff.html#handoff-conversation-phone` | 390×844 (phone) |

## Screens/Handoff/handoff-looped-in

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Marisol looped in, shown under Who's on it, nobody emailed, drawn for dec7 |  | `handoff.html#handoff-looped-in` | 1440×1000 |
| `Phone` | Marisol looped in, nobody emailed, drawn for dec7 (390 px) |  | `handoff.html#handoff-looped-in-phone` | 390×844 (phone) |

## Screens/Handoff/handoff-sent-by-wren

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | after Wren replies, Sent by Wren, still in Needs a human until done, drawn for dec7 |  | `handoff.html#handoff-sent-by-wren` | 1440×1000 |
| `Phone` | after Wren replies, Sent by Wren, still in Needs a human until done, drawn for dec7 (390 p |  | `handoff.html#handoff-sent-by-wren-phone` | 390×844 (phone) |

## Screens/Handoff/handoff-write

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Write the reply pressed, an empty composer that sends as Wren, drawn for dec7 |  | `handoff.html#handoff-write` | 1440×1000 |
| `Phone` | Write the reply pressed, an empty composer that sends as Wren, drawn for dec7 (390 px) |  | `handoff.html#handoff-write-phone` | 390×844 (phone) |

## Screens/Inbox/inbox

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | /inbox/all, the first conversation open |  | `answer.html#inbox` | 1440×1000 |
| `Phone` | /inbox/all, the list alone, with the dock (390 px) |  | `answer.html#inbox-phone` | 390×844 (phone) |

## Screens/Inbox/inbox-after-onboarding

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | the inbox right after onboarding |  | `first-run.html#inbox-after-onboarding` | 1440×1000 |
| `Phone` | the inbox right after onboarding (390 px) |  | `first-run.html#inbox-after-onboarding-phone` | 390×844 (phone) |

## Screens/Inbox/inbox-ami-paused

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Ami paused, Nell Abara's conversation with no draft, the composer still works, drawn for d |  | `answer.html#inbox-ami-paused` | 1440×1000 |
| `Phone` | Ami paused, Nell Abara's conversation with no draft, the composer still works, drawn for d |  | `answer.html#inbox-ami-paused-phone` | 390×844 (phone) |

## Screens/Inbox/inbox-cant-be-done

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Nell Abara, a teammate approved the same draft first, "That can't be done now", drawn for  |  | `answer.html#inbox-cant-be-done` | 1440×1000 |
| `Phone` | Nell Abara, a teammate approved the same draft first, "That can't be done now", drawn for  |  | `answer.html#inbox-cant-be-done-phone` | 390×844 (phone) |

## Screens/Inbox/inbox-done-reopen

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | a done conversation, "Marked done" and Reopen, from the Done filter |  | `answer.html#inbox-done-reopen` | 1440×1000 |
| `Phone` | a done conversation, "Marked done" and Reopen, from the Done filter (390 px) |  | `answer.html#inbox-done-reopen-phone` | 390×844 (phone) |

## Screens/Inbox/inbox-draft

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Nell Abara, "I was charged twice this month", what Ami checked and Ami's draft |  | `answer.html#inbox-draft` | 1440×1000 |
| `Phone` | Nell Abara, "I was charged twice this month", what Ami checked and Ami's draft (390 px) |  | `answer.html#inbox-draft-phone` | 390×844 (phone) |

## Screens/Inbox/inbox-empty-queue

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Kind words on the Needs you filter, nothing waiting, drawn for dec7 |  | `answer.html#inbox-empty-queue` | 1440×1000 |
| `Phone` | Kind words on the Needs you filter, nothing waiting, drawn for dec7 (390 px) |  | `answer.html#inbox-empty-queue-phone` | 390×844 (phone) |

## Screens/Inbox/inbox-find

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Find, "charged" typed, Nell Abara's conversation found, drawn for dec7 |  | `answer.html#inbox-find` | 1440×1000 |

## Screens/Inbox/inbox-find-no-match

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Find, no match, "No matches", drawn for dec7 |  | `answer.html#inbox-find-no-match` | 1440×1000 |

## Screens/Inbox/inbox-limit-near

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Fledgling, 16 conversations left this month (drawn for billing) |  | `answer.html#inbox-limit-near` | 1440×1000 |
| `Phone` | Fledgling, 16 conversations left this month (drawn for billing) (390 px) |  | `answer.html#inbox-limit-near-phone` | 390×844 (phone) |

## Screens/Inbox/inbox-limit-reached

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Fledgling, this month's 100 conversations used (drawn for billing) |  | `answer.html#inbox-limit-reached` | 1440×1000 |
| `Phone` | Fledgling, this month's 100 conversations used (390 px, drawn for billing) |  | `answer.html#inbox-limit-reached-phone` | 390×844 (phone) |

## Screens/Inbox/inbox-low-confidence

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Cedric Quennell, Ami 52% sure, "Needs you", no draft, Move offered, drawn for dec7 |  | `answer.html#inbox-low-confidence` | 1440×1000 |
| `Phone` | Cedric Quennell, Ami 52% sure, "Needs you", no draft, Move offered, drawn for dec7 (390 px |  | `answer.html#inbox-low-confidence-phone` | 390×844 (phone) |

## Screens/Inbox/inbox-move

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Nell Abara, the Move menu open, listing the other pigeonholes, drawn for dec7 |  | `answer.html#inbox-move` | 1440×1000 |
| `Phone` | Nell Abara, the Move sheet, listing the other pigeonholes, drawn for dec7 (390 px) |  | `answer.html#inbox-move-phone` | 390×844 (phone) |

## Screens/Inbox/inbox-not-sent

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Nell Abara, "The reply was not sent", the draft back with Try again, drawn for dec7 |  | `answer.html#inbox-not-sent` | 1440×1000 |
| `Phone` | Nell Abara, "The reply was not sent", the draft back with Try again, drawn for dec7 (390 p |  | `answer.html#inbox-not-sent-phone` | 390×844 (phone) |

## Screens/Inbox/inbox-over-seats

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Kwame's view, the team over Fledgling's 2 seats (drawn for billing) |  | `answer.html#inbox-over-seats` | 1440×1000 |
| `Phone` | Kwame's view, the team over Fledgling's 2 seats (drawn for billing) (390 px) |  | `answer.html#inbox-over-seats-phone` | 390×844 (phone) |

## Screens/Inbox/inbox-past-due

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | the last payment didn't go through (drawn for billing) |  | `answer.html#inbox-past-due` | 1440×1000 |
| `Phone` | the last payment didn't go through (drawn for billing) (390 px) |  | `answer.html#inbox-past-due-phone` | 390×844 (phone) |

## Screens/Inbox/inbox-pigeonhole

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | one pigeonhole's queue, /inbox/billing |  | `answer.html#inbox-pigeonhole` | 1440×1000 |
| `Phone` | one pigeonhole's queue, /inbox/billing (390 px) |  | `answer.html#inbox-pigeonhole-phone` | 390×844 (phone) |

## Screens/Inbox/inbox-sent

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Nell Abara, Ami's reply sent from "Ami at Bird Seed", approved by Wren, $58.00 refunded, d |  | `answer.html#inbox-sent` | 1440×1000 |
| `Phone` | Nell Abara, Ami's reply sent from "Ami at Bird Seed", approved by Wren, $58.00 refunded, d |  | `answer.html#inbox-sent-phone` | 390×844 (phone) |

## Screens/Inbox/inbox-sent-undo

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Nell Abara, "Sent, and the refund is on its way" with Undo (10), nothing sent yet, drawn f |  | `answer.html#inbox-sent-undo` | 1440×1000 |
| `Phone` | Nell Abara, "Sent, and the refund is on its way" with Undo (10), nothing sent yet, drawn f |  | `answer.html#inbox-sent-undo-phone` | 390×844 (phone) |

## Screens/Inbox/inbox-snooze

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Nell Abara, the Snooze menu open (Later today, Tomorrow morning, Next Monday), drawn for d |  | `answer.html#inbox-snooze` | 1440×1000 |
| `Phone` | Nell Abara, the Snooze sheet (Later today, Tomorrow morning, Next Monday), drawn for dec7  |  | `answer.html#inbox-snooze-phone` | 390×844 (phone) |

## Screens/Inbox/inbox-snoozed

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Billing, the Snoozed filter, one row "Snoozed until tomorrow, 9:00 AM", drawn for dec7 |  | `answer.html#inbox-snoozed` | 1440×1000 |
| `Phone` | Billing, the Snoozed filter, one row "Snoozed until tomorrow, 9:00 AM", drawn for dec7 (39 |  | `answer.html#inbox-snoozed-phone` | 390×844 (phone) |

## Screens/Inbox/inbox-take-over

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Nell Abara, "Take it from here", the draft set aside and an empty composer, drawn for dec7 |  | `answer.html#inbox-take-over` | 1440×1000 |
| `Phone` | Nell Abara, "Take it from here", the draft set aside and an empty composer, drawn for dec7 |  | `answer.html#inbox-take-over-phone` | 390×844 (phone) |

## Screens/Inbox/inbox-trial-ending

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | the Flock trial ends in 3 days without a card, "Add a card", drawn for dec7 |  | `answer.html#inbox-trial-ending` | 1440×1000 |
| `Phone` | the Flock trial ends in 3 days without a card, "Add a card", drawn for dec7 (390 px) |  | `answer.html#inbox-trial-ending-phone` | 390×844 (phone) |

## Screens/First run/invite-accept

*screen.* 

Built from: Sign-in frame. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | the invitation link, signed out, Join Bird Seed on Pigeon, drawn for dec7 |  | `team.html#invite-accept` | 1440×1000 |
| `Phone` | the invitation link, signed out, Join Bird Seed on Pigeon, drawn for dec7 (390 px) |  | `team.html#invite-accept-phone` | 390×844 (phone) |

## Screens/First run/invite-expired

*screen.* 

Built from: Sign-in frame. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | an invitation that was used or has expired, drawn for dec7 |  | `team.html#invite-expired` | 1440×1000 |
| `Phone` | an invitation that was used or has expired, drawn for dec7 (390 px) |  | `team.html#invite-expired-phone` | 390×844 (phone) |

## Screens/First run/onboarding-address

*screen.* 

Built from: Onboarding frame. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | step 1, "Your inbox", nothing entered |  | `first-run.html#onboarding-address` | 1440×1000 |
| `Phone` | step 1, "Your inbox", nothing entered (390 px) |  | `first-run.html#onboarding-address-phone` | 390×844 (phone) |

## Screens/First run/onboarding-address-gmail-history

*screen.* 

Built from: Onboarding frame. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Gmail connected, the past mail and the history choice |  | `first-run.html#onboarding-address-gmail-history` | 1440×1000 |
| `Phone` | Gmail connected, the past mail and the history choice (390 px) |  | `first-run.html#onboarding-address-gmail-history-phone` | 390×844 (phone) |

## Screens/First run/onboarding-autonomy

*screen.* 

Built from: Onboarding frame. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | step 4, "The leash" |  | `first-run.html#onboarding-autonomy` | 1440×1000 |
| `Phone` | step 4, "The leash" (390 px) |  | `first-run.html#onboarding-autonomy-phone` | 390×844 (phone) |

## Screens/First run/onboarding-connectors

*screen.* 

Built from: Onboarding frame. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | step 3, 0 of 3 connected |  | `first-run.html#onboarding-connectors` | 1440×1000 |
| `Phone` | step 3, 0 of 3 connected (390 px) |  | `first-run.html#onboarding-connectors-phone` | 390×844 (phone) |

## Screens/First run/onboarding-done

*screen.* 

Built from: Onboarding frame. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | "All set", "Ami is in the air." |  | `first-run.html#onboarding-done` | 1440×1000 |
| `Phone` | "All set", "Ami is in the air." (390 px) |  | `first-run.html#onboarding-done-phone` | 390×844 (phone) |

## Screens/First run/onboarding-pigeonholes

*screen.* 

Built from: Onboarding frame. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | step 2 with the seed's read |  | `first-run.html#onboarding-pigeonholes` | 1440×1000 |
| `Phone` | step 2 with the seed's read (390 px) |  | `first-run.html#onboarding-pigeonholes-phone` | 390×844 (phone) |

## Screens/First run/onboarding-pigeonholes-after-gmail

*screen.* 

Built from: Onboarding frame. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | step 2 after the Gmail trip, the fake inbox read |  | `first-run.html#onboarding-pigeonholes-after-gmail` | 1440×1000 |
| `Phone` | step 2 after the Gmail trip, the fake inbox read (390 px) |  | `first-run.html#onboarding-pigeonholes-after-gmail-phone` | 390×844 (phone) |

## Screens/Inbox/page-menu-phone

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Phone` | the Pages sheet (390 px) |  | `answer.html#page-menu-phone` | 390×844 (phone) |

## Screens/Settings/pigeonhole-added

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Partnerships added last, owned by Marisol, Draft only, drawn for dec7 |  | `tune.html#pigeonhole-added` | 1440×1000 |
| `Phone` | Partnerships added last, owned by Marisol, Draft only, drawn for dec7 (390 px) |  | `tune.html#pigeonhole-added-phone` | 390×844 (phone) |

## Screens/Settings/pigeonhole-edit

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | the "Edit Billing" dialog |  | `tune.html#pigeonhole-edit` | 1440×1000 |
| `Phone` | the "Edit Billing" dialog (390 px) |  | `tune.html#pigeonhole-edit-phone` | 390×844 (phone) |

## Screens/Settings/pigeonhole-name-taken

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | the "New pigeonhole" dialog refusing a taken name, drawn for dec7 |  | `tune.html#pigeonhole-name-taken` | 1440×1000 |
| `Phone` | the "New pigeonhole" dialog refusing a taken name, drawn for dec7 (390 px) |  | `tune.html#pigeonhole-name-taken-phone` | 390×844 (phone) |

## Screens/Settings/pigeonhole-new

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | the "New pigeonhole" dialog |  | `tune.html#pigeonhole-new` | 1440×1000 |
| `Phone` | the "New pigeonhole" dialog (390 px) |  | `tune.html#pigeonhole-new-phone` | 390×844 (phone) |

## Screens/Settings/pigeonhole-settings

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | /pigeonhole-settings |  | `tune.html#pigeonhole-settings` | 1440×1000 |
| `Phone` | /pigeonhole-settings (390 px) |  | `tune.html#pigeonhole-settings-phone` | 390×844 (phone) |

## Screens/Settings/rename-workspace

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | the dialog, from the account menu |  | `tune.html#rename-workspace` | 1440×1000 |
| `Phone` | the dialog, from Menu (390 px) |  | `tune.html#rename-workspace-phone` | 390×844 (phone) |

## Screens/Flocks/return-flight

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Return flight, "Invoices missing the VAT number", landed, all told |  | `flock.html#return-flight` | 1440×1000 |
| `Phone` | Return flight, "Invoices missing the VAT number", landed, all told (390 px) |  | `flock.html#return-flight-phone` | 390×844 (phone) |

## Screens/Flocks/return-flight-by-hand

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | "Slack notifications arriving twice", landed and told by hand |  | `flock.html#return-flight-by-hand` | 1440×1000 |
| `Phone` | "Slack notifications arriving twice", landed and told by hand (390 px) |  | `flock.html#return-flight-by-hand-phone` | 390×844 (phone) |

## Screens/Emails/return-flight-email

*screen.* 

Built from: Email page. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live templ |  | `emails.html#return-flight-email` | 1440×1000 |
| `Phone` | the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live templ |  | `emails.html#return-flight-email-phone` | 390×844 (phone) |
| `Flock` | the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live templ |  | `flock.html#return-flight-email` | 1440×1000 |
| `FlockPhone` | the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live templ |  | `flock.html#return-flight-email-phone` | 390×844 (phone) |

## Screens/Flocks/return-flight-partial

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Return flight, "Invoices missing the VAT number", landed, 3 of 14 notes not delivered, dra |  | `flock.html#return-flight-partial` | 1440×1000 |
| `Phone` | Return flight, "Invoices missing the VAT number", landed, 3 of 14 notes not delivered, dra |  | `flock.html#return-flight-partial-phone` | 390×844 (phone) |

## Screens/First run/sign-in

*screen.* 

Built from: Sign-in frame. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | /sign-in, signed out |  | `first-run.html#sign-in` | 1440×1000 |
| `Phone` | /sign-in, signed out (390 px) |  | `first-run.html#sign-in-phone` | 390×844 (phone) |

## Screens/First run/sign-in-expired

*screen.* 

Built from: Sign-in frame. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | a link that cannot be used (/sign-in#token=…) |  | `first-run.html#sign-in-expired` | 1440×1000 |
| `Phone` | a link that cannot be used (/sign-in#token=…) (390 px) |  | `first-run.html#sign-in-expired-phone` | 390×844 (phone) |

## Screens/First run/sign-in-sent

*screen.* 

Built from: Sign-in frame. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | "Check your email" after Send link |  | `first-run.html#sign-in-sent` | 1440×1000 |
| `Phone` | "Check your email" after Send link (390 px) |  | `first-run.html#sign-in-sent-phone` | 390×844 (phone) |

## Screens/Site/site-changelog

*screen.* 

Built from: Site frame. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | /changelog, signed out |  | `visit.html#site-changelog` | 1440×1000 |
| `Phone` | /changelog, signed out (390 px) |  | `visit.html#site-changelog-phone` | 390×844 (phone) |

## Screens/Site/site-changelog-signed-in

*screen.* 

Built from: Site frame. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | /changelog signed in |  | `visit.html#site-changelog-signed-in` | 1440×1000 |
| `Phone` | /changelog signed in (390 px) |  | `visit.html#site-changelog-signed-in-phone` | 390×844 (phone) |

## Screens/Site/site-home

*screen.* 

Built from: Site frame. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | /, signed out |  | `visit.html#site-home` | 1440×1000 |
| `Phone` | /, signed out (390 px) |  | `visit.html#site-home-phone` | 390×844 (phone) |

## Screens/Site/site-home-signed-in

*screen.* 

Built from: Site frame. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | / signed in, the header's "Open Pigeon" |  | `visit.html#site-home-signed-in` | 1440×1000 |
| `Phone` | / signed in, the header's "Open Pigeon" (390 px) |  | `visit.html#site-home-signed-in-phone` | 390×844 (phone) |

## Screens/Site/site-menu-phone

*screen.* 

Built from: Site frame. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Phone` | the website's menu open (390 px) |  | `visit.html#site-menu-phone` | 390×844 (phone) |

## Screens/Site/site-not-found

*screen.* 

Built from: Site frame. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | a page that isn't there, signed out, drawn for dec7 |  | `visit.html#site-not-found` | 1440×1000 |
| `Phone` | a page that isn't there, signed out, drawn for dec7 (390 px) |  | `visit.html#site-not-found-phone` | 390×844 (phone) |

## Screens/Site/site-privacy

*screen.* 

Built from: Site frame. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | /privacy, signed out, drawn for dec7 |  | `visit.html#site-privacy` | 1440×1000 |
| `Phone` | /privacy, signed out, drawn for dec7 (390 px) |  | `visit.html#site-privacy-phone` | 390×844 (phone) |

## Screens/Site/site-terms

*screen.* 

Built from: Site frame. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | /terms, signed out, drawn for dec7 |  | `visit.html#site-terms` | 1440×1000 |
| `Phone` | /terms, signed out, drawn for dec7 (390 px) |  | `visit.html#site-terms-phone` | 390×844 (phone) |

## Screens/Emails/slack-reply

*screen.* 

Built from: Email page. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7 |  | `emails.html#slack-reply` | 1440×1000 |
| `Phone` | #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7 (390  |  | `emails.html#slack-reply-phone` | 390×844 (phone) |

## Screens/Team/team

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | /team, the team and the invitations |  | `team.html#team` | 1440×1000 |
| `Phone` | /team, the team and the invitations (390 px) |  | `team.html#team-phone` | 390×844 (phone) |

## Screens/Team/team-invite-fledgling

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | on Fledgling, a third person refused (drawn for billing) |  | `team.html#team-invite-fledgling` | 1440×1000 |
| `Phone` | on Fledgling, a third person refused (drawn for billing) (390 px) |  | `team.html#team-invite-fledgling-phone` | 390×844 (phone) |

## Screens/Team/team-invite-flock

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | on Flock, inviting adds a seat, the price before sending (drawn for billing) |  | `team.html#team-invite-flock` | 1440×1000 |
| `Phone` | on Flock, inviting adds a seat, the price before sending (drawn for billing) (390 px) |  | `team.html#team-invite-flock-phone` | 390×844 (phone) |

## Screens/Team/team-invite-refused-member

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | inviting someone already on the team, refused, drawn for dec7 |  | `team.html#team-invite-refused-member` | 1440×1000 |
| `Phone` | inviting someone already on the team, refused, drawn for dec7 (390 px) |  | `team.html#team-invite-refused-member-phone` | 390×844 (phone) |

## Screens/Team/team-invite-refused-not-email

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | an address that isn't an email, refused, drawn for dec7 |  | `team.html#team-invite-refused-not-email` | 1440×1000 |
| `Phone` | an address that isn't an email, refused, drawn for dec7 (390 px) |  | `team.html#team-invite-refused-not-email-phone` | 390×844 (phone) |

## Screens/Team/team-invite-sent

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | invitation sent to new@birdseed.example, listed as sent just now, drawn for dec7 |  | `team.html#team-invite-sent` | 1440×1000 |
| `Phone` | invitation sent to new@birdseed.example, listed as sent just now, drawn for dec7 (390 px) |  | `team.html#team-invite-sent-phone` | 390×844 (phone) |

## Screens/Team/team-teammate

*screen.* 

Built from: App shell. Import them; don't restyle them here.

| Export | Shows | Args | Prototype | Size |
| --- | --- | --- | --- | --- |
| `Desktop` | Kwame's view as a teammate, inviting still works, drawn for dec7 |  | `team.html#team-teammate` | 1440×1000 |
| `Phone` | Kwame's view as a teammate, inviting still works, drawn for dec7 (390 px) |  | `team.html#team-teammate-phone` | 390×844 (phone) |
html#team-teammate-phone` | 390×844 (phone) |
