# Pigeon design system

Pigeon: the shared inbox for software teams. Every thing here is cut live from the eleven prototypes in design/prototypes/. Calm, warm, precise: ink on warm paper, violet for Ami, green for done. No shadows, no gradients, no dark theme, no icon-library icons.

Not in scope, though the prototypes show them: Native mobile apps: the prototypes cover desktop and a 390 px phone web width only.,Loading states: no prototype draws one; flagged, not invented.,Dark mode: Q-1 rules it out; the dark values serve on-ink surfaces only.

## Components

### Button

*component.* Every action. The plain filled style for the one main action on a screen, secondary for the rest, quiet for minor actions.

One filled (primary) button per screen. Destructive actions only inside a confirm dialog.

Accessibility: A native button (or link styled as one) labelled by its words or aria-label; Enter and Space activate it; the focus ring comes from --focus-ring.

Root classes: `pg-btn pg-btn--tool pg-btn--secondary pg-btn--sm pg-btn--quiet pg-btn--lg sign-in-google`.

Props: `tone` (primary, secondary, quiet); `size` (md, lg, sm).

Used in: Dialog, Banner, Toast, Card, Empty state, Composer, Ami draft, Ami status, Setting row, Email, Chat widget, Site frame, Widget page, Sign-in frame, Onboarding frame.

**Filled, the screen's one primary action** (`answer.html#inbox`, 63×44; tone: primary)

```text
Done
```

**Secondary** (`answer.html#inbox`, 96×44; tone: secondary, size: md)

```text
Mark done
```

**Quiet, inside a card** (`tune.html#ami`, 81×44; tone: quiet)

```text
Remove
```

**Large, for auth forms** (`first-run.html#sign-in`, 310×52; tone: primary, size: lg)

```text
Continue with Google
```

**Small, in a card row** (`tune.html#ami`, 61×44; tone: secondary, size: sm)

```text
Draft
```

### Chip

*component.* A short status in words, on rows, messages and cards.

Status is in words, never color alone. Sentence case.

Accessibility: Plain text (or a link) read as one short phrase; color carries no meaning on its own.

Root classes: `pg-chip pg-chip--green pg-chip--row pg-chip--violet pg-chip--solid`.

Props: `tone` (neutral, violet, green, solid).

Used in: Card, Conversation row, Email.

**Neutral** (`answer.html#inbox`, 89×24; tone: neutral)

```text
Sent by Ami
```

**Violet, Ami is waiting for a person** (`answer.html#inbox`, 88×24; tone: violet)

```text
Ami drafted
```

**Green, sent alone** (`answer.html#inbox`, 89×24; tone: green)

```text
Sent by Ami
```

**Solid, handed to a person** (`answer.html#inbox`, 80×24; tone: solid)

```text
Needs you
```

### Marker

*component.* The 10 px round dot that colors a pigeonhole, on sidebar items and conversation rows.

Each pigeonhole keeps one marker color everywhere it appears.

Accessibility: aria-hidden decoration; the pigeonhole name carries the meaning.

Root classes: `pg-marker`.

Props: `kind` (bug, billing, how-to, feature-request, urgent, shooed).

Used in: Conversation row, Sidebar item.

**In the sidebar, on ink** (`tune.html#ami`, 10×10; kind: bug)

```text

```

**On a conversation row** (`answer.html#inbox`, 10×10; kind: bug)

```text

```

### Field

*component.* A labelled text input, on forms and settings pages.

The label sits above the input. An error replaces the hint with one line that says what to do.

Accessibility: A real <label> for the input; the error is tied to the input with aria-describedby and announces with it.

Root classes: `pg-field pg-field--sm`.

Props: `state` (default, error).

Used in: Chat widget, Widget page, Sign-in frame, Onboarding frame.

**Labelled text field** (`connect.html#connector-manage-chat-widget`, 360×91; state: default)

```text
Allowed sites
```

**Field with an error** (`tune.html#ami-rule-too-long`, 996×127; state: error)

```text
New rule
That rule is too long. Keep it to one sentence of up to 200 characters.
One sentence, up to 200 characters. 250 of 200
```

### Select

*component.* Choosing one person or option from a short list.

Options are people or Pigeon settings, never raw IDs.

Accessibility: A native select with a visible label; arrow keys move through options.

Root classes: `pg-select`.

**Choosing the pigeonhole owner** (`tune.html#pigeonhole-edit`, 360×44)

```text
Wren
Marisol
Ingrid
Kwame
Teo
Ami
Everyone
Nobody
```

### Switch

*component.* One setting that is on or off, such as Return flight or Pause Ami.

A switch changes something immediately; a row explains what it does.

Accessibility: role="switch" with aria-checked; the row text labels it; Space toggles.

Root classes: `pg-switch`.

Props: `checked` (boolean).

**On: Return flight armed** (`flock.html#flock`, 56×44; checked: true)

```text

```

**Off** (`flock.html#flock-return-flight-off`, 56×44; checked: false)

```text

```

### Segmented

*component.* Choosing between two or three visible options, such as how to connect Stripe.

Two or three options only; more belongs in a select.

Accessibility: aria-pressed on each segment; the group is one labelled control.

Root classes: `pg-seg`.

**Choosing how to connect** (`connect.html#connector-permission-stripe`, 270×44)

```text
Paste a key
Connect with Stripe
```

### Filter pill

*component.* One queue filter above the conversation list.

Filters sit in one row above the list; the pressed one is the current filter.

Accessibility: aria-pressed marks the active filter; each pill is a button with clear words.

Root classes: `pg-filter`.

Props: `pressed` (boolean).

Used in: Conversation list.

**Pressed, the current filter** (`answer.html#inbox`, 44×44; pressed: true)

```text
All
```

**Unpressed** (`answer.html#inbox`, 93×44; pressed: false)

```text
Needs you
```

### Dialog

*component.* A confirm, a form or Find, centered over the page.

Destructive actions live in a dialog that says what will happen. One filled button per dialog.

Accessibility: role="dialog" with a title; focus moves in on open and returns on close; Escape closes.

Root classes: `pg-dialog`.

Built from: Button.

**Confirm cancel, with the destructive action** (`billing.html#billing-cancel`, 520×237)

```text
Cancel Flock?
Flock stays on until December 18, the end of the month you've paid for. Then Bird Seed moves to Fledgling: 100 conversations a month and 2 seats. Nothing is deleted, and you can keep Flock any time before then.
Cancel Flock
Keep Flock
```

**Find on the phone** (`answer.html#find-phone`, 390×94)

```text
Find
```

### Sheet

*component.* A phone menu (snooze, move, pages) rising from the bottom.

Sheets are a phone pattern; the same actions sit in a dialog or menu on desktop.

Accessibility: role="dialog" with a title and a labelled close button; focus is trapped while open.

Root classes: `pg-phone-sheet pg-phone-sheet--top`.

**Snooze choices** (`answer.html#inbox-snooze-phone`, 390×216)

```text
Snooze until
Later today
Tomorrow morning
Next Monday
```

### Menu

*component.* A short list of actions from a trigger, such as snooze or the account menu.

Items are verbs or places, with a sublabel only when it adds meaning.

Accessibility: The trigger has aria-haspopup="menu" and aria-expanded; arrow keys move, Escape closes.

Root classes: `pg-menu pg-me-menu pg-menu--sheet`.

**The account menu** (`tune.html#account-menu`, 208×273)

```text
WREN CASTELLANOS
Bird Seed
Team
Billing
Replay setup
Rename workspace
Sign out
```

**Snooze choices** (`answer.html#inbox-snooze`, 220×168)

```text
SNOOZE UNTIL
Later today
Tomorrow morning
Next Monday
```

### Notice

*component.* A short message inside a page or card, such as a bad API key.

One line of what happened, one of what to do next.

Accessibility: Read as one block; errors use a role that announces.

Root classes: `pg-notice`.

**Slack refused the connection** (`connect.html#connector-slack-refused`, 1128×45)

```text
Slack was not connected. Nothing was read.
```

### Banner

*component.* A page-wide message at the top of the content, such as a trial ending.

A banner names the state and gives one action; it never blocks the page.

Accessibility: The first thing read after the page title; announced as a status.

Root classes: `pg-banner bl-banner`.

Built from: Button.

**Card added, drawn for billing** (`billing.html#billing-card-added`, 1128×81)

```text
Card added
Visa ending 4242 is on file. Flock carries on after the trial, and the first payment is $145.00 on December 1.
```

**The Fledgling conversation count banner** (`billing.html#billing-fledgling`, 1128×81)

```text
16 conversations left this month.
The count starts again on December 1. Flock has no limit, and the first 14 days are free.
Try Flock free for 14 days
```

### Toast

*component.* Confirming a sent update, with Undo when it can be undone.

One sentence. If the action can be undone, Undo sits in the toast.

Accessibility: Announced politely; Undo is a real button.

Root classes: `pg-toast`.

Built from: Button.

**Update sent** (`flock.html#flock-update-sent`, 211×41)

```text
Update sent to 41 people.
```

**Sent, with Undo** (`tune.html#ami-rule-removed`, 333×65)

```text
Rule removed
Never promise a date for a fix.
Undo (5)
```

### Card

*component.* A bordered surface grouping one thing: a message, a form section, a fact set.

No shadows, no gradients; a card separates with a border. On ink it switches to the on-ink palette.

Accessibility: A section with a heading when it groups a topic.

Root classes: `pg-card pg-card--strong pg-card--wash pg-card--message pg-card--ink pg-on-ink bl-seats`.

Built from: Button, Chip.

Props: `surface` (default, strong, wash, message, on-ink).

**Strong, an emphasized section** (`tune.html#ami`, 401×431; surface: strong)

```text
Autonomy, by pigeonhole
Bug
Draft
Ask first
Send
Billing
Draft
Ask first
Send
How-to
Draft
Ask first
Send
Feature request
Draft
Ask first
Send
Urgent
Draft
Ask first
Send
```

**Wash, a violet tinted section** (`tune.html#ami`, 1128×278; surface: wash)

```text
House rules
Never promise a date for a fix.Remove
Anything legal or about contracts goes to a human.Remove
If someone is upset twice, hand over and say so.Remove
Add a rule in plain words
```

**Message card in the thread** (`answer.html#inbox`, 580×87; surface: message)

```text
Oskar Oyelowo
10:36 AM via Gmail
Hi, how do I invite a teammate to our workspace?
```

**On ink** (`billing.html#billing`, 301×230; surface: on-ink)

```text
Seats
Everyone on the team is a seat. On Flock each seat is $29.00 a month, and a new seat starts when the person you invite joins.
Open Team
```

**Default** (`tune.html#ami`, 704×614; surface: default)

```text
What Ami did this morning
Every step is logged
10:42 AM
Drafted a refund reply for Nell Abara
Found a duplicate $58.00 charge in Stripe.
Waiting for approval
10:38 AM
Answered "How do I invite a teammate?"
Used the Notion page on seats and invites.
Sent alone
10:21 AM
Matched a new export complaint to #212
Same Safari export failure as 40 earlier messages.
Added to a flock
10:05 AM
Passed a contract question to a person
House rule: legal topics go to a human.
Handed to Wren
9:47 AM
Drafted a plan change for Hana Morikawa
Monthly to annual, with the prorated amount.
Waiting for approval
9:30 AM
Answered "Where are my exports?"
Linked the Downloads page and the flock update.
Sent alone
9:12 AM
Shooed 11 cold sales pitches
None of them reached the inbox.
Sent alone
```

### Avatar

*component.* A person's initials in a colored circle.

Initials, never photos. The color pair is set per person.

Accessibility: aria-hidden when the name is beside it; labelled with the name when alone.

Root classes: `pg-av`.

Used in: Account trigger, Person row, App shell.

**In the conversation** (`answer.html#inbox`, 32×32)

```text
WC
```

### Account trigger

*component.* The person and their role at the foot of the sidebar; opens the account menu.

Sits at the very foot of the sidebar, on ink.

Accessibility: aria-label with the name and "account menu"; aria-expanded when open.

Root classes: `pg-me pg-me-trigger`.

Built from: Avatar.

Used in: App shell.

**Wren, on ink** (`answer.html#inbox`, 208×52)

```text
WC
Wren Castellanos
Head of customers
```

### Stat

*component.* One number and what it counts, in a row of stats.

The number is big; the label says what it counts, in words.

Accessibility: Read as "38 answered alone today" from its parts.

Root classes: `pg-stat pg-stat--ink`.

Props: `tone` (default, on-ink).

**On ink** (`tune.html#ami`, 270×119; tone: on-ink)

```text
38
answered alone today
```

**Default** (`billing.html#billing`, 375×119; tone: default)

```text
5
seats in use
```

### Tile

*component.* One connector or link, with its mark, name and one line.

The mark is the brand's own; the line says what the connector does.

Accessibility: The name is the accessible name; state is in words.

Root classes: `pg-tile`.

**A connected connector** (`connect.html#connectors`, 101×44)

```text
Gmail
```

**Choosing connectors in onboarding** (`first-run.html#onboarding-connectors`, 180×64)

```text
Stripe
Charges and plans, for billing answers.
```

### Empty state

*component.* A queue or page with nothing in it.

Say what is empty in a sentence, then give the one next action.

Accessibility: A heading and a line; the action is a real button.

Root classes: `pg-empty`.

Built from: Button.

Used in: Conversation list.

**The queue is empty** (`answer.html#inbox-empty-queue`, 320×157)

```text
Nothing needs you here
Ami answered all 5 in Kind words. New ones show up here when a person is needed.
```

**A page that is not here** (`answer.html#app-not-found`, 1064×217)

```text
That page isn't here
The link may be old, or the page was moved.
Back to the inbox
```

### Link

*component.* A violet in-text link.

Links say where they go; never "click here".

Accessibility: Real <a> with an href; focus ring from --focus-ring.

Root classes: `pg-link`.

**Help link in the conversation** (`answer.html#inbox-pigeonhole`, 220×19)

```text
How do I invite a teammate?
```

### Skip link

*component.* The first focusable thing on every signed-in page.

Visible only on focus; jumps to the main content.

Accessibility: A real anchor to #main; focus:true sample shows its focus state.

Root classes: `pg-skip`.

Used in: App shell.

**On keyboard focus** (`answer.html#inbox`, 149×60)

```text
Skip to content
```

### Brand

*component.* The pigeon mark and wordmark, wherever Pigeon introduces itself.

The mark draws with ground/ink/orange tokens so it works on ink and on paper.

Accessibility: Linked to the inbox with an aria-label; the mark is aria-hidden.

Root classes: `pg-brand`.

Used in: App shell.

**On ink, in the sidebar** (`answer.html#inbox`, 208×44)

```text
pigeon
```

**On paper, on the site** (`visit.html#site-home`, 127×44)

```text
pigeon
```

## Inbox

### Conversation row

*pattern.* One conversation in the queue.

Time in mono, subject bold, one-line snippet that truncates; the open row carries aria-current.

Accessibility: A link row with aria-label "name, time, subject"; aria-current on the open row.

Root classes: `pg-row`.

Built from: Marker, Chip.

Props: `state` (open, unread).

Used in: Conversation list.

**The open row** (`answer.html#inbox`, 320×123; state: open)

```text
Oskar Oyelowo
10:36 AM
How do I invite a teammate?
Hi, how do I invite a teammate to our workspace?
Sent by Ami
```

**A waiting row** (`answer.html#inbox`, 320×124; state: unread)

```text
Cedric Quennell
10:20 AM
Different rates for weekends
We bill weekend work at a higher rate. Could the rate depend on the day?
Needs you
```

**Phone row** (`answer.html#inbox-phone`, 389×123; state: open)

```text
Oskar Oyelowo
10:36 AM
How do I invite a teammate?
Hi, how do I invite a teammate to our workspace?
Sent by Ami
```

### Conversation list

*pattern.* The list column: title, filters, rows, show more.

Filters in one row; rows truncate; Show more pages instead of scrolling forever.

Accessibility: A labelled list; the count is in words.

Root classes: `pg-queue`.

Built from: Conversation row, Filter pill, Empty state.

Props: `state` (filled, empty).

**Filled** (`answer.html#inbox`, 321×1000; state: filled)

```text
Inbox
61 open
All
Needs you
Ami handled
Snoozed
Done
Oskar Oyelowo
10:36 AM
How do I invite a teammate?
Hi, how do I invite a teammate to our workspace?
Sent by Ami
Nell Abara
10:31 AM
I was charged twice this month
Hi, I just looked at our card statement and Bird Seed charged us twice on November 3rd. Same amount both times. Can you
Ami drafted
Cedric Quennell
10:20 AM
Different rates for weekends
We bill weekend work at a higher rate. Could the rate depend on the day?
Needs you
Bastien Gentile
10:16 AM
Remove a client
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Naomi Quiroga
10:14 AM
Add a second admin
Can another person manage billing for us?
Sent by Ami
Edda Bellweather
10:10 AM
Thanks to the whole team
Thanks to the whole team for the new invoice layout, our clients love it.
Sent by Ami
Viktor Elmgren
10:05 AM
Changing our renewal terms
Hi, our renewal is coming up on December 1st. Before we sign again we'd like to talk about a two-year term, and whether
Needs you
Ines Grimaldi
10:05 AM
Link time entries to calendar events
Can time entries be created from my calendar events?
Needs you
Chidi Kovalenko
10:02 AM
Reset my password
I forgot my password, how do I reset it?
Sent by Ami
Anders Koll
10:02 AM
Need an invoice with our VAT number
Could you add our VAT ID to the October invoice? We need it for our accountant, and the one we received does not show
Ami drafted
Hana Morikawa
9:47 AM
Switching from monthly to annual
We would like to move to annual billing. Can you tell us what the prorated amount would be for this month?
Needs you
Ines Okafor
9:40 AM
A budget alert on projects
I'd love an alert when a project reaches 80 percent of its budget.
Sent by Ami
Lior Sefton
9:40 AM
Logo paste ignored by the new editor
Cannot paste a logo into an invoice note, the new editor ignores it.
Ami drafted
Asha Ibarra
9:36 AM
Pause the timer
Is there a pause button on the timer?
Sent by Ami
Selma Valdez
9:31 AM
Track time from my phone
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Chidi Nakagawa
9:33 AM
Timesheets vanished after the sync
All of last week's timesheets are gone after the overnight sync. This is urgent, we invoice today.
Needs you
Fabio Strand
9:30 AM
Share a report with a client
How do I share a report with a client?
Sent by Ami
Naomi Rowntree
9:28 AM
Where are my exports?
I pressed Export but I cannot find the file. Where do my exports go?
Sent by Ami
Paola Benedetti
9:22 AM
Second time asking about data deletion
This is the second time I am asking about deleting our data, and nobody has answered me yet. Please write back today.
Needs you
Luz Yardley
9:20 AM
Great support
Just wanted to say your support has been wonderful.
Sent by Ami
Yusuf Rahal
9:15 AM
Receipt went to the wrong email
Our receipts still go to someone who left the company. Can you send them to our finance address instead?
Sent by Ami
Zane Yamamoto
9:05 AM
Image paste broken in the new editor
Image paste is broken in the new invoice editor.
Ami drafted
Alba Thackeray
8:55 AM
Zapier connection
Do you have a Zapier connection?
Sent by Ami
Ilse Okafor
8:52 AM
Merge two projects
We made two projects for the same client, can they be merged?
Sent by Ami
Anselm Radcliffe
8:48 AM
Set an hourly rate per project
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Saoirse Okafor
8:48 AM
Set a weekly hours reminder
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Vera Gentile
8:46 AM
Import entries from a spreadsheet
Can I import time entries from a spreadsheet?
Sent by Ami
Agnes Okonkwo
8:40 AM
Best timesheets I've used
This is the best timesheet tool I've used in ten years of freelancing.
Sent by Ami
Abel Tennant
8:35 AM
Archive a finished project
How do I archive a project that is finished?
Sent by Ami
Perrin Novak
8:15 AM
Screenshot paste does nothing in invoices
Pasting a screenshot into an invoice does nothing since the new editor.
Ami drafted
Ravi Kasprzak
8:10 AM
Per-client reports
Can you add a report that groups hours by client?
Sent by Ami
Clio Winslow
8:12 AM
Whole team locked out
Nobody on our team of 15 can sign in since 8 this morning. We have a client deadline today.
Needs you
Zora Faulkner
8:05 AM
Invoice PDF cuts off the last line
The last line item is cut off in the PDF of our latest invoice.
Needs you
Elodie Sandoval
8:00 AM
Thank you for the quick answer
Thank you for the quick answer yesterday, it fixed everything.
Sent by Ami
Calla Rowntree
7:57 AM
Edit a time entry
I logged hours on the wrong day, can I edit the entry?
Sent by Ami
Jarek Strand
7:51 AM
Send an invoice to a client
How do I send an invoice to one of my clients?
Sent by Ami
Cedric Yamamoto
7:30 AM
Recurring invoices
Is there a way to set up an invoice that repeats every month?
Sent by Ami
Eero Salazar
7:20 AM
Can't paste images into invoices
Can't paste images into invoices
Ami drafted
Hallie Grimaldi
7:15 AM
You saved my launch
You saved my launch. The invoice fix came exactly when we needed it, thank you!
Sent by Ami
Yara Rowntree
7:03 AM
Download all my invoices
How can I download every invoice from this year?
Sent by Ami
Bastien Fenwick
6:50 AM
Invoice reminders by text message
Could invoices send a reminder by text message as well as email?
Sent by Ami
Emre Dunmore
6:33 AM
Rename a project
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Pablo Kettering
6:19 AM
Change the invoice currency
Can invoices be in euros instead of dollars?
Sent by Ami
Otti Tennant
6:13 AM
Add a tax rate to invoices
Where can I add tax to my invoices?
Sent by Ami
Linnea Ibarra
6:05 AM
Do you integrate with Jira?
Do you integrate with Jira? We track all our work there.
Sent by Ami
Bryn Yardley
5:58 AM
Change my email
How do I change the email address on my account?
Sent by Ami
Camille Duret
Yesterday
Do you offer a nonprofit discount?
We are a small nonprofit and wondered whether there is a discount for organizations like ours.
Needs you
Cosima Grimaldi
Yesterday
Team timesheet approvals
Could a manager approve timesheets before they go on an invoice?
Sent by Ami
Sunniva Abernathy
Yesterday
Timer keeps running after I stop it
I pressed stop on the timer and it kept counting for another hour.
Needs you
Emeka Nwosu
Yesterday
Can you fill in our security questionnaire?
Our procurement team needs a completed security questionnaire before we can renew. Can you fill in the attached form?
Needs you
Show more
```

**Empty** (`answer.html#inbox-empty-queue`, 321×1000; state: empty)

```text
Kind words
5 open
All
Needs you
Ami handled
Snoozed
Done
Nothing needs you here
Ami answered all 5 in Kind words. New ones show up here when a person is needed.
```

**Phone list** (`answer.html#inbox-phone`, 390×6418; state: filled)

```text
Inbox
61 open
All
Needs you
Ami handled
Snoozed
Done
Oskar Oyelowo
10:36 AM
How do I invite a teammate?
Hi, how do I invite a teammate to our workspace?
Sent by Ami
Nell Abara
10:31 AM
I was charged twice this month
Hi, I just looked at our card statement and Bird Seed charged us twice on November 3rd. Same amount both times. Can you
Ami drafted
Cedric Quennell
10:20 AM
Different rates for weekends
We bill weekend work at a higher rate. Could the rate depend on the day?
Needs you
Bastien Gentile
10:16 AM
Remove a client
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Naomi Quiroga
10:14 AM
Add a second admin
Can another person manage billing for us?
Sent by Ami
Edda Bellweather
10:10 AM
Thanks to the whole team
Thanks to the whole team for the new invoice layout, our clients love it.
Sent by Ami
Viktor Elmgren
10:05 AM
Changing our renewal terms
Hi, our renewal is coming up on December 1st. Before we sign again we'd like to talk about a two-year term, and whether
Needs you
Ines Grimaldi
10:05 AM
Link time entries to calendar events
Can time entries be created from my calendar events?
Needs you
Chidi Kovalenko
10:02 AM
Reset my password
I forgot my password, how do I reset it?
Sent by Ami
Anders Koll
10:02 AM
Need an invoice with our VAT number
Could you add our VAT ID to the October invoice? We need it for our accountant, and the one we received does not show
Ami drafted
Hana Morikawa
9:47 AM
Switching from monthly to annual
We would like to move to annual billing. Can you tell us what the prorated amount would be for this month?
Needs you
Ines Okafor
9:40 AM
A budget alert on projects
I'd love an alert when a project reaches 80 percent of its budget.
Sent by Ami
Lior Sefton
9:40 AM
Logo paste ignored by the new editor
Cannot paste a logo into an invoice note, the new editor ignores it.
Ami drafted
Asha Ibarra
9:36 AM
Pause the timer
Is there a pause button on the timer?
Sent by Ami
Selma Valdez
9:31 AM
Track time from my phone
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Chidi Nakagawa
9:33 AM
Timesheets vanished after the sync
All of last week's timesheets are gone after the overnight sync. This is urgent, we invoice today.
Needs you
Fabio Strand
9:30 AM
Share a report with a client
How do I share a report with a client?
Sent by Ami
Naomi Rowntree
9:28 AM
Where are my exports?
I pressed Export but I cannot find the file. Where do my exports go?
Sent by Ami
Paola Benedetti
9:22 AM
Second time asking about data deletion
This is the second time I am asking about deleting our data, and nobody has answered me yet. Please write back today.
Needs you
Luz Yardley
9:20 AM
Great support
Just wanted to say your support has been wonderful.
Sent by Ami
Yusuf Rahal
9:15 AM
Receipt went to the wrong email
Our receipts still go to someone who left the company. Can you send them to our finance address instead?
Sent by Ami
Zane Yamamoto
9:05 AM
Image paste broken in the new editor
Image paste is broken in the new invoice editor.
Ami drafted
Alba Thackeray
8:55 AM
Zapier connection
Do you have a Zapier connection?
Sent by Ami
Ilse Okafor
8:52 AM
Merge two projects
We made two projects for the same client, can they be merged?
Sent by Ami
Anselm Radcliffe
8:48 AM
Set an hourly rate per project
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Saoirse Okafor
8:48 AM
Set a weekly hours reminder
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Vera Gentile
8:46 AM
Import entries from a spreadsheet
Can I import time entries from a spreadsheet?
Sent by Ami
Agnes Okonkwo
8:40 AM
Best timesheets I've used
This is the best timesheet tool I've used in ten years of freelancing.
Sent by Ami
Abel Tennant
8:35 AM
Archive a finished project
How do I archive a project that is finished?
Sent by Ami
Perrin Novak
8:15 AM
Screenshot paste does nothing in invoices
Pasting a screenshot into an invoice does nothing since the new editor.
Ami drafted
Ravi Kasprzak
8:10 AM
Per-client reports
Can you add a report that groups hours by client?
Sent by Ami
Clio Winslow
8:12 AM
Whole team locked out
Nobody on our team of 15 can sign in since 8 this morning. We have a client deadline today.
Needs you
Zora Faulkner
8:05 AM
Invoice PDF cuts off the last line
The last line item is cut off in the PDF of our latest invoice.
Needs you
Elodie Sandoval
8:00 AM
Thank you for the quick answer
Thank you for the quick answer yesterday, it fixed everything.
Sent by Ami
Calla Rowntree
7:57 AM
Edit a time entry
I logged hours on the wrong day, can I edit the entry?
Sent by Ami
Jarek Strand
7:51 AM
Send an invoice to a client
How do I send an invoice to one of my clients?
Sent by Ami
Cedric Yamamoto
7:30 AM
Recurring invoices
Is there a way to set up an invoice that repeats every month?
Sent by Ami
Eero Salazar
7:20 AM
Can't paste images into invoices
Can't paste images into invoices
Ami drafted
Hallie Grimaldi
7:15 AM
You saved my launch
You saved my launch. The invoice fix came exactly when we needed it, thank you!
Sent by Ami
Yara Rowntree
7:03 AM
Download all my invoices
How can I download every invoice from this year?
Sent by Ami
Bastien Fenwick
6:50 AM
Invoice reminders by text message
Could invoices send a reminder by text message as well as email?
Sent by Ami
Emre Dunmore
6:33 AM
Rename a project
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Pablo Kettering
6:19 AM
Change the invoice currency
Can invoices be in euros instead of dollars?
Sent by Ami
Otti Tennant
6:13 AM
Add a tax rate to invoices
Where can I add tax to my invoices?
Sent by Ami
Linnea Ibarra
6:05 AM
Do you integrate with Jira?
Do you integrate with Jira? We track all our work there.
Sent by Ami
Bryn Yardley
5:58 AM
Change my email
How do I change the email address on my account?
Sent by Ami
Camille Duret
Yesterday
Do you offer a nonprofit discount?
We are a small nonprofit and wondered whether there is a discount for organizations like ours.
Needs you
Cosima Grimaldi
Yesterday
Team timesheet approvals
Could a manager approve timesheets before they go on an invoice?
Sent by Ami
Sunniva Abernathy
Yesterday
Timer keeps running after I stop it
I pressed stop on the timer and it kept counting for another hour.
Needs you
Emeka Nwosu
Yesterday
Can you fill in our security questionnaire?
Our procurement team needs a completed security questionnaire before we can renew. Can you fill in the attached form?
Needs you
Show more
```

### Thread message

*pattern.* One message inside the conversation thread.

Who wrote it and when sit above the words; Ami's messages carry the violet treatment.

Accessibility: Author and time are read before the body.

Root classes: `pg-msg pg-msg--ami`.

**Ami's reply in the thread** (`answer.html#inbox`, 520×111)

```text
Ami
10:38 AM
Hi Oskar, in Bird Seed open Settings, then People, and choose Add a person. They get an email and join with one click.
```

### Composer

*pattern.* Writing a reply or a flock update.

Says who it sends as; one filled button to send.

Accessibility: A labelled textarea; the send button states its action.

Root classes: `pg-composer`.

Built from: Button.

**Reply as Wren** (`answer.html#inbox-take-over`, 580×297)

```text
Your reply to Nell
Sends from Wren, not from Ami.
Send
```

**Writing a flock update** (`flock.html#flock-write-update`, 299×552)

```text
Write an update to all 41
WHAT EACH PERSON GETS
From Wren Castellanos, in their own thread
Hi Nell, the fix for Safari exports is in review now. We expect it live by Friday, and you'll hear from us the moment it is.
Each of the 41 gets it once, on the channel they wrote on.
Send to 41 people
Cancel
```

### Ami draft

*pattern.* A reply Ami drafted, waiting for approval.

Shows the confidence and the source; Approve and send is the one filled button.

Accessibility: The confidence is in words, not color alone.

Root classes: `pg-draft`.

Built from: Button.

**A draft with its confidence** (`answer.html#inbox-draft`, 580×291)

```text
Ami's draft
Billing is set to Ask first
Hi Nell, you're right, and I'm sorry about that. A payment retry on November 3rd charged your card a second time even though the first had gone through. I've refunded the duplicate $58.00, and it should reach your card in 3 to 5 business days. Nothing else on your account has changed.
Also refund $58.00 in Stripe when this sends
Approve and send
Edit draft
Take it from here
```

**Phone draft** (`answer.html#inbox-draft-phone`, 358×377)

```text
Ami's draft
Billing is set to Ask first
Hi Nell, you're right, and I'm sorry about that. A payment retry on November 3rd charged your card a second time even though the first had gone through. I've refunded the duplicate $58.00, and it should reach your card in 3 to 5 business days. Nothing else on your account has changed.
Also refund $58.00 in Stripe when this sends
Edit draft
Take it from here
```

### Page banner

*pattern.* The banner row at the top of a page's content.

Full width of the content column; one action at most. Draws the same .pg-banner root as the Banner component by design: the pattern is that banner sized for a page top.

Accessibility: Announced as a status before the content.

Root classes: `pg-banner bl-banner`.

**Card added, with its action** (`billing.html#billing-card-added`, 1128×81)

```text
Card added
Visa ending 4242 is on file. Flock carries on after the trial, and the first payment is $145.00 on December 1.
```

## App shell

### Ami status

*pattern.* The live Ami line at the foot of the sidebar.

One bold status line and one line of what it did today.

Accessibility: A status that updates politely.

Root classes: `pg-ami-status`.

Built from: Button.

Props: `state` (working, paused).

Used in: App shell.

**Working** (`answer.html#inbox`, 208×85; state: working)

```text
Ami is working
38 answered alone today. 6 drafts wait for you.
```

**Paused** (`answer.html#inbox-ami-paused`, 208×156; state: paused)

```text
Ami is paused
Messages are still sorted, and nothing is drafted or sent.
Resume Ami
```

### Sidebar item

*pattern.* One view or pigeonhole in the sidebar.

Counts in mono; the current view carries aria-current; pigeonhole items carry their marker.

Accessibility: aria-label "name, count open"; aria-current="page" on the open view.

Root classes: `pg-side-item pg-side-item--hole`.

Built from: Marker.

Props: `current` (boolean); `kind` (view, pigeonhole).

Used in: App shell.

**The current view** (`answer.html#inbox`, 208×44; current: true, kind: view)

```text
Inbox
61
```

**A pigeonhole with its marker** (`tune.html#ami`, 208×40; current: false, kind: pigeonhole)

```text
Bug
12
```

### Sidebar find

*pattern.* Find at the top of the sidebar.

A search field, never a button that opens a page.

Accessibility: input type="search" with aria-label="Find".

Root classes: `pg-side-find`.

Used in: App shell.

**Empty find field** (`answer.html#inbox`, 208×40)

```text

```

## Settings

### Setting row

*pattern.* One labelled setting with its control, on Ami and settings pages.

The label names the setting; the control sits right or below; a sublabel explains in one line.

Accessibility: The row text labels the control.

Root classes: `ami-autonomy-row`.

Built from: Button.

**Autonomy pills for one pigeonhole** (`tune.html#ami`, 359×65)

```text
Bug
Draft
Ask first
Send
```

## Team

### Person row

*pattern.* One teammate on the team page.

Initials avatar, name, role; their state in words.

Accessibility: Read as "name, role, state".

Root classes: `team-member`.

Built from: Avatar.

**A teammate row** (`team.html#team`, 746×70)

```text
WC
Wren Castellanos
Head of customers
wren.castellanos@birdseed.example
```

## Flocks

### Steps

*pattern.* The timeline of what happened in a flock.

Each step: when, then what, shortest first.

Accessibility: An ordered list; times are read as words.

Root classes: `pg-steps`.

**A flock's timeline** (`flock.html#flock`, 299×245)

```text
Reported
Mon. First 3 messages matched by Ami.
Linked
Mon. Issue opened by Wren from the flock.
Fix in review
Wed. GitHub pull request #482, reviewer Ingrid.
Shipped
Not yet.
```

## Emails

### Email

*pattern.* The envelope and card every Pigeon email is drawn in.

Envelope header states From and To; the card holds the words.

Accessibility: Heading first; links are real links.

Root classes: `em-mail`.

Built from: Button, Chip.

Used in: Email page.

**The sign-in email** (`emails.html#email-sign-in`, 560×479)

```text
pigeon
Your sign-in link for Pigeon
Press the button to sign in to Pigeon as wren.castellanos@birdseed.example.
Sign in to Pigeon
The link works once, for 15 minutes.
If you didn't ask for this, ignore it.
Pigeon, the shared support inbox for Bird Seed. You get this email because you're on Bird Seed's team.
```

**A receipt** (`emails.html#email-receipt`, 560×814)

```text
pigeon
Paid
Receipt for November 18
Thanks. Here is the receipt for Bird Seed's Flock plan.
Date
November 18
Workspace
Bird Seed
Plan
Flock, 5 seats
Each seat
$29.00 a month
Paid with
Visa ending 4242
Status
Paid
Total
$145.00
Download receipt
Every receipt is also in Billing. The next payment is $145.00 on December 18.
Pigeon, the shared support inbox for Bird Seed. You get this email because you manage Bird Seed's billing.
```

## Chat widget

### Chat widget

*pattern.* The customer-facing chat window on Bird Seed.

Says "A person is on the way" when a human takes over; starters are real questions.

Accessibility: A labelled dialog with a close button; messages read oldest first.

Root classes: `pg-widget`.

Built from: Button, Field.

**Offering help** (`customer.html#chat-widget`, 400×640)

```text
×
Ami
Bird Seed's AI agent. A person is one tap away.
Ask a question
Ami answers first. Choose Talk to a person at any time.
I have a question about billing
Something isn't working
How do I get started?
Talk to a person
Send
```

**In conversation** (`customer.html#chat-widget-conversation`, 400×640)

```text
×
Ami
Bird Seed's AI agent. A person is one tap away.
How do I get started?
Ami is writing
Talk to a person
Send
```

## Layouts

### App shell

*layout.* The frame every signed-in page sits in: ink sidebar, resizable columns, phone bar and dock.

Every signed-in screen renders inside it; a screen never draws its own sidebar, menu or header.

Accessibility: Skip link first, then landmarks: nav Views, nav Pigeonholes, main #main.

Root classes: `pg-shell`.

Built from: Skip link, Brand, Sidebar find, Sidebar item, Ami status, Account trigger, Avatar.

Used in: account-menu, ami, app-error, app-error-phone, app-not-found, app-not-found-phone, billing, bottom-menu-phone, connector-disconnect, connector-manage, connector-permission, connectors, context-menu-phone, feedback-list, feedback-new, find-phone, flock, flock-link-issue, flocks-list, handoff, inbox, inbox-conversation-phone, inbox-list-phone, page-menu-phone, pigeonhole-edit, pigeonhole-settings, rename-workspace, team.

**Desktop, the inbox inside the shell** (`answer.html#inbox`, 1440×1000)

```text
Skip to content
pigeon
Inbox
61
Flocks
3
Ami
6 drafts
Connectors
6 of 6
PIGEONHOLES
Edit
Bug
12
Billing
7
How-to
23
Feature request
9
Urgent
2
Needs a human
3
Kind words
5
Shooed
64
+
New pigeonhole
Ami is working
38 answered alone today. 6 drafts wait for you.
Feedback
0
WC
Wren Castellanos
Head of customers
Inbox
61 open
All
Needs you
Ami handled
Snoozed
Done
Oskar Oyelowo
10:36 AM
How do I invite a teammate?
Hi, how do I invite a teammate to our workspace?
Sent by Ami
Nell Abara
10:31 AM
I was charged twice this month
Hi, I just looked at our card statement and Bird Seed charged us twice on November 3rd. Same amount both times. Can you
Ami drafted
Cedric Quennell
10:20 AM
Different rates for weekends
We bill weekend work at a higher rate. Could the rate depend on the day?
Needs you
Bastien Gentile
10:16 AM
Remove a client
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Naomi Quiroga
10:14 AM
Add a second admin
Can another person manage billing for us?
Sent by Ami
Edda Bellweather
10:10 AM
Thanks to the whole team
Thanks to the whole team for the new invoice layout, our clients love it.
Sent by Ami
Viktor Elmgren
10:05 AM
Changing our renewal terms
Hi, our renewal is coming up on December 1st. Before we sign again we'd like to talk about a two-year term, and whether
Needs you
Ines Grimaldi
10:05 AM
Link time entries to calendar events
Can time entries be created from my calendar events?
Needs you
Chidi Kovalenko
10:02 AM
Reset my password
I forgot my password, how do I reset it?
Sent by Ami
Anders Koll
10:02 AM
Need an invoice with our VAT number
Could you add our VAT ID to the October invoice? We need it for our accountant, and the one we received does not show
Ami drafted
Hana Morikawa
9:47 AM
Switching from monthly to annual
We would like to move to annual billing. Can you tell us what the prorated amount would be for this month?
Needs you
Ines Okafor
9:40 AM
A budget alert on projects
I'd love an alert when a project reaches 80 percent of its budget.
Sent by Ami
Lior Sefton
9:40 AM
Logo paste ignored by the new editor
Cannot paste a logo into an invoice note, the new editor ignores it.
Ami drafted
Asha Ibarra
9:36 AM
Pause the timer
Is there a pause button on the timer?
Sent by Ami
Selma Valdez
9:31 AM
Track time from my phone
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Chidi Nakagawa
9:33 AM
Timesheets vanished after the sync
All of last week's timesheets are gone after the overnight sync. This is urgent, we invoice today.
Needs you
Fabio Strand
9:30 AM
Share a report with a client
How do I share a report with a client?
Sent by Ami
Naomi Rowntree
9:28 AM
Where are my exports?
I pressed Export but I cannot find the file. Where do my exports go?
Sent by Ami
Paola Benedetti
9:22 AM
Second time asking about data deletion
This is the second time I am asking about deleting our data, and nobody has answered me yet. Please write back today.
Needs you
Luz Yardley
9:20 AM
Great support
Just wanted to say your support has been wonderful.
Sent by Ami
Yusuf Rahal
9:15 AM
Receipt went to the wrong email
Our receipts still go to someone who left the company. Can you send them to our finance address instead?
Sent by Ami
Zane Yamamoto
9:05 AM
Image paste broken in the new editor
Image paste is broken in the new invoice editor.
Ami drafted
Alba Thackeray
8:55 AM
Zapier connection
Do you have a Zapier connection?
Sent by Ami
Ilse Okafor
8:52 AM
Merge two projects
We made two projects for the same client, can they be merged?
Sent by Ami
Anselm Radcliffe
8:48 AM
Set an hourly rate per project
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Saoirse Okafor
8:48 AM
Set a weekly hours reminder
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Vera Gentile
8:46 AM
Import entries from a spreadsheet
Can I import time entries from a spreadsheet?
Sent by Ami
Agnes Okonkwo
8:40 AM
Best timesheets I've used
This is the best timesheet tool I've used in ten years of freelancing.
Sent by Ami
Abel Tennant
8:35 AM
Archive a finished project
How do I archive a project that is finished?
Sent by Ami
Perrin Novak
8:15 AM
Screenshot paste does nothing in invoices
Pasting a screenshot into an invoice does nothing since the new editor.
Ami drafted
Ravi Kasprzak
8:10 AM
Per-client reports
Can you add a report that groups hours by client?
Sent by Ami
Clio Winslow
8:12 AM
Whole team locked out
Nobody on our team of 15 can sign in since 8 this morning. We have a client deadline today.
Needs you
Zora Faulkner
8:05 AM
Invoice PDF cuts off the last line
The last line item is cut off in the PDF of our latest invoice.
Needs you
Elodie Sandoval
8:00 AM
Thank you for the quick answer
Thank you for the quick answer yesterday, it fixed everything.
Sent by Ami
Calla Rowntree
7:57 AM
Edit a time entry
I logged hours on the wrong day, can I edit the entry?
Sent by Ami
Jarek Strand
7:51 AM
Send an invoice to a client
How do I send an invoice to one of my clients?
Sent by Ami
Cedric Yamamoto
7:30 AM
Recurring invoices
Is there a way to set up an invoice that repeats every month?
Sent by Ami
Eero Salazar
7:20 AM
Can't paste images into invoices
Can't paste images into invoices
Ami drafted
Hallie Grimaldi
7:15 AM
You saved my launch
You saved my launch. The invoice fix came exactly when we needed it, thank you!
Sent by Ami
Yara Rowntree
7:03 AM
Download all my invoices
How can I download every invoice from this year?
Sent by Ami
Bastien Fenwick
6:50 AM
Invoice reminders by text message
Could invoices send a reminder by text message as well as email?
Sent by Ami
Emre Dunmore
6:33 AM
Rename a project
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Pablo Kettering
6:19 AM
Change the invoice currency
Can invoices be in euros instead of dollars?
Sent by Ami
Otti Tennant
6:13 AM
Add a tax rate to invoices
Where can I add tax to my invoices?
Sent by Ami
Linnea Ibarra
6:05 AM
Do you integrate with Jira?
Do you integrate with Jira? We track all our work there.
Sent by Ami
Bryn Yardley
5:58 AM
Change my email
How do I change the email address on my account?
Sent by Ami
Camille Duret
Yesterday
Do you offer a nonprofit discount?
We are a small nonprofit and wondered whether there is a discount for organizations like ours.
Needs you
Cosima Grimaldi
Yesterday
Team timesheet approvals
Could a manager approve timesheets before they go on an invoice?
Sent by Ami
Sunniva Abernathy
Yesterday
Timer keeps running after I stop it
I pressed stop on the timer and it kept counting for another hour.
Needs you
Emeka Nwosu
Yesterday
Can you fill in our security questionnaire?
Our procurement team needs a completed security questionnaire before we can renew. Can you fill in the attached form?
Needs you
Show more
How do I invite a teammate?
How-to
Sorted by Ami, 95% sure
Done
Snooze
Move
Oskar Oyelowo
10:36 AM via Gmail
Hi, how do I invite a teammate to our workspace?
Ami
10:38 AM
Hi Oskar, in Bird Seed open Settings, then People, and choose Add a person. They get an email and join with one click.
Ami answered this
If nothing else is needed, mark it done. It opens again if Oskar Oyelowo writes back.
Mark done
Write the reply
Ask Ami for a starting point
OO
Oskar Oyelowo
oskar.oyelowo@mailoskaroyelo.example
Plan
Not checked yet
Customer since
Not checked yet
Conversations
1
Last rating
None yet
```

**Phone, with bar and dock** (`answer.html#inbox-phone`, 390×844)

```text
Skip to content
Pages
Inbox
61 open
All
Needs you
Ami handled
Snoozed
Done
Oskar Oyelowo
10:36 AM
How do I invite a teammate?
Hi, how do I invite a teammate to our workspace?
Sent by Ami
Nell Abara
10:31 AM
I was charged twice this month
Hi, I just looked at our card statement and Bird Seed charged us twice on November 3rd. Same amount both times. Can you
Ami drafted
Cedric Quennell
10:20 AM
Different rates for weekends
We bill weekend work at a higher rate. Could the rate depend on the day?
Needs you
Bastien Gentile
10:16 AM
Remove a client
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Naomi Quiroga
10:14 AM
Add a second admin
Can another person manage billing for us?
Sent by Ami
Edda Bellweather
10:10 AM
Thanks to the whole team
Thanks to the whole team for the new invoice layout, our clients love it.
Sent by Ami
Viktor Elmgren
10:05 AM
Changing our renewal terms
Hi, our renewal is coming up on December 1st. Before we sign again we'd like to talk about a two-year term, and whether
Needs you
Ines Grimaldi
10:05 AM
Link time entries to calendar events
Can time entries be created from my calendar events?
Needs you
Chidi Kovalenko
10:02 AM
Reset my password
I forgot my password, how do I reset it?
Sent by Ami
Anders Koll
10:02 AM
Need an invoice with our VAT number
Could you add our VAT ID to the October invoice? We need it for our accountant, and the one we received does not show
Ami drafted
Hana Morikawa
9:47 AM
Switching from monthly to annual
We would like to move to annual billing. Can you tell us what the prorated amount would be for this month?
Needs you
Ines Okafor
9:40 AM
A budget alert on projects
I'd love an alert when a project reaches 80 percent of its budget.
Sent by Ami
Lior Sefton
9:40 AM
Logo paste ignored by the new editor
Cannot paste a logo into an invoice note, the new editor ignores it.
Ami drafted
Asha Ibarra
9:36 AM
Pause the timer
Is there a pause button on the timer?
Sent by Ami
Selma Valdez
9:31 AM
Track time from my phone
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Chidi Nakagawa
9:33 AM
Timesheets vanished after the sync
All of last week's timesheets are gone after the overnight sync. This is urgent, we invoice today.
Needs you
Fabio Strand
9:30 AM
Share a report with a client
How do I share a report with a client?
Sent by Ami
Naomi Rowntree
9:28 AM
Where are my exports?
I pressed Export but I cannot find the file. Where do my exports go?
Sent by Ami
Paola Benedetti
9:22 AM
Second time asking about data deletion
This is the second time I am asking about deleting our data, and nobody has answered me yet. Please write back today.
Needs you
Luz Yardley
9:20 AM
Great support
Just wanted to say your support has been wonderful.
Sent by Ami
Yusuf Rahal
9:15 AM
Receipt went to the wrong email
Our receipts still go to someone who left the company. Can you send them to our finance address instead?
Sent by Ami
Zane Yamamoto
9:05 AM
Image paste broken in the new editor
Image paste is broken in the new invoice editor.
Ami drafted
Alba Thackeray
8:55 AM
Zapier connection
Do you have a Zapier connection?
Sent by Ami
Ilse Okafor
8:52 AM
Merge two projects
We made two projects for the same client, can they be merged?
Sent by Ami
Anselm Radcliffe
8:48 AM
Set an hourly rate per project
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Saoirse Okafor
8:48 AM
Set a weekly hours reminder
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Vera Gentile
8:46 AM
Import entries from a spreadsheet
Can I import time entries from a spreadsheet?
Sent by Ami
Agnes Okonkwo
8:40 AM
Best timesheets I've used
This is the best timesheet tool I've used in ten years of freelancing.
Sent by Ami
Abel Tennant
8:35 AM
Archive a finished project
How do I archive a project that is finished?
Sent by Ami
Perrin Novak
8:15 AM
Screenshot paste does nothing in invoices
Pasting a screenshot into an invoice does nothing since the new editor.
Ami drafted
Ravi Kasprzak
8:10 AM
Per-client reports
Can you add a report that groups hours by client?
Sent by Ami
Clio Winslow
8:12 AM
Whole team locked out
Nobody on our team of 15 can sign in since 8 this morning. We have a client deadline today.
Needs you
Zora Faulkner
8:05 AM
Invoice PDF cuts off the last line
The last line item is cut off in the PDF of our latest invoice.
Needs you
Elodie Sandoval
8:00 AM
Thank you for the quick answer
Thank you for the quick answer yesterday, it fixed everything.
Sent by Ami
Calla Rowntree
7:57 AM
Edit a time entry
I logged hours on the wrong day, can I edit the entry?
Sent by Ami
Jarek Strand
7:51 AM
Send an invoice to a client
How do I send an invoice to one of my clients?
Sent by Ami
Cedric Yamamoto
7:30 AM
Recurring invoices
Is there a way to set up an invoice that repeats every month?
Sent by Ami
Eero Salazar
7:20 AM
Can't paste images into invoices
Can't paste images into invoices
Ami drafted
Hallie Grimaldi
7:15 AM
You saved my launch
You saved my launch. The invoice fix came exactly when we needed it, thank you!
Sent by Ami
Yara Rowntree
7:03 AM
Download all my invoices
How can I download every invoice from this year?
Sent by Ami
Bastien Fenwick
6:50 AM
Invoice reminders by text message
Could invoices send a reminder by text message as well as email?
Sent by Ami
Emre Dunmore
6:33 AM
Rename a project
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Pablo Kettering
6:19 AM
Change the invoice currency
Can invoices be in euros instead of dollars?
Sent by Ami
Otti Tennant
6:13 AM
Add a tax rate to invoices
Where can I add tax to my invoices?
Sent by Ami
Linnea Ibarra
6:05 AM
Do you integrate with Jira?
Do you integrate with Jira? We track all our work there.
Sent by Ami
Bryn Yardley
5:58 AM
Change my email
How do I change the email address on my account?
Sent by Ami
Camille Duret
Yesterday
Do you offer a nonprofit discount?
We are a small nonprofit and wondered whether there is a discount for organizations like ours.
Needs you
Cosima Grimaldi
Yesterday
Team timesheet approvals
Could a manager approve timesheets before they go on an invoice?
Sent by Ami
Sunniva Abernathy
Yesterday
Timer keeps running after I stop it
I pressed stop on the timer and it kept counting for another hour.
Needs you
Emeka Nwosu
Yesterday
Can you fill in our security questionnaire?
Our procurement team needs a completed security questionnaire before we can renew. Can you fill in the attached form?
Needs you
Show more
Find
conversations, messages, pages
Menu
```

### Site frame

*layout.* The public website frame: header, sections, footer.

Marketing copy only; sign-in links back to the app.

Accessibility: A real header and footer; headings in order.

Root classes: `site-frame site-hero-inner`.

Built from: Button (seen in the samples).

Used in: site-changelog, site-home, site-not-found, site-privacy, site-terms.

**The home page inside the site frame** (`visit.html#site-home`, 1384×726)

```text
THE SHARED INBOX FOR SOFTWARE TEAMS
Every message finds its way home.
Pigeon sorts every customer message into the right pigeonhole, drafts the answer, and tells people the moment their fix ships. Your support@ address stops being a rooftop full of birds.
Start free
See Ami at work
Free for your first 100 conversations a month. No card.
JUST LANDED
"I was charged twice this month"
Sorted to Billing. Ami is drafting.
BUG
12
Export fails on Safari
Login loop on mobile
BILLING
7
Charged twice
Need an invoice
HOW-TO
23
Invite a teammate?
Change my email
Where are exports?
REQUESTS
9
Dark mode, please
URGENT
2
Whole team locked out
NEEDS A HUMAN
3
Contract question
KIND WORDS
5
You saved my launch
SHOOED
64
Spam and cold pitches never reach a person.
```

**Phone** (`visit.html#site-home-phone`, 390×844)

```text
THE SHARED INBOX FOR SOFTWARE TEAMS
Every message finds its way home.
Pigeon sorts every customer message into the right pigeonhole, drafts the answer, and tells people the moment their fix ships. Your support@ address stops being a rooftop full of birds.
Start free
See Ami at work
Free for your first 100 conversations a month. No card.
JUST LANDED
"I was charged twice this month"
Sorted to Billing. Ami is drafting.
BUG
12
Export fails on Safari
Login loop on mobile
BILLING
7
Charged twice
Need an invoice
HOW-TO
23
Invite a teammate?
Change my email
Where are exports?
REQUESTS
9
Dark mode, please
URGENT
2
Whole team locked out
NEEDS A HUMAN
3
Contract question
KIND WORDS
5
You saved my launch
SHOOED
64
Spam and cold pitches never reach a person.
```

### Email page

*layout.* The page frame for transactional email previews.

Centered card on paper; nothing interactive beyond links.

Accessibility: One h1, the email subject.

Root classes: `em-page`.

Built from: Email.

Used in: email-ami-reply, email-chat-reply, email-flock-update, email-holding-reply, email-invite, email-payment-failed, email-person-reply, email-receipt, email-sign-in, email-trial-ending, return-flight-email, slack-reply.

**The email page** (`emails.html#email-sign-in`, 1440×1000)

```text
Your sign-in link for Pigeon
From
Pigeon <hello@trypigeon.app>
To
wren.castellanos@birdseed.example
Sent
Today, 9:02 AM
pigeon
Your sign-in link for Pigeon
Press the button to sign in to Pigeon as wren.castellanos@birdseed.example.
Sign in to Pigeon
The link works once, for 15 minutes.
If you didn't ask for this, ignore it.
Pigeon, the shared support inbox for Bird Seed. You get this email because you're on Bird Seed's team.
```

**Phone** (`emails.html#email-sign-in-phone`, 390×844)

```text
Your sign-in link for Pigeon
From
Pigeon <hello@trypigeon.app>
To
wren.castellanos@birdseed.example
Sent
Today, 9:02 AM
pigeon
Your sign-in link for Pigeon
Press the button to sign in to Pigeon as wren.castellanos@birdseed.example.
Sign in to Pigeon
The link works once, for 15 minutes.
If you didn't ask for this, ignore it.
Pigeon, the shared support inbox for Bird Seed. You get this email because you're on Bird Seed's team.
```

### Widget page

*layout.* The customer-side page holding the chat widget.

The widget floats over the demo site; the page exists to host it. Draws the same .pg-widget root as the Chat widget pattern by design: the layout is the page that hosts it.

Accessibility: The widget is the labelled dialog; the page behind is inert.

Root classes: `pg-widget`.

Built from: Button (seen in the samples), Field (seen in the samples).

Used in: chat-widget, customer-help.

**Widget over the demo page** (`customer.html#chat-widget`, 400×640)

```text
×
Ami
Bird Seed's AI agent. A person is one tap away.
Ask a question
Ami answers first. Choose Talk to a person at any time.
I have a question about billing
Something isn't working
How do I get started?
Talk to a person
Send
```

**Phone** (`customer.html#chat-widget-phone`, 390×844)

```text
×
Ami
Bird Seed's AI agent. A person is one tap away.
Ask a question
Ami answers first. Choose Talk to a person at any time.
I have a question about billing
Something isn't working
How do I get started?
Talk to a person
Send
```

### Sign-in frame

*layout.* The frame for sign-in, sent-link and expired-link pages, and invite acceptance.

A centered brand and card on paper; nothing competes with the one action.

Accessibility: One h1; the form is labelled; errors announce.

Root classes: `sign-in`.

Built from: Field, Button.

Used in: invite-accept, invite-expired, sign-in, sign-in-expired, sign-in-sent.

**Sign in to Pigeon** (`first-run.html#sign-in`, 1440×1000)

```text
pigeon
Sign in to Pigeon
Enter your email and we'll send you a link.
Continue with Google
or
Email
Send link
```

**Accepting an invite** (`team.html#invite-accept`, 1440×1000)

```text
pigeon
Join Bird Seed on Pigeon
Wren Castellanos invited you to answer Bird Seed's customers together. This invitation is for new@birdseed.example.
Join Bird Seed
or
Join with Google
```

### Onboarding frame

*layout.* The wizard frame for first-run onboarding: rail with steps, step content.

The rail shows where you are; one question per step.

Accessibility: Steps are a labelled list; the current step is aria-current.

Root classes: `ob-wizard`.

Built from: Field, Button.

Used in: onboarding-address, onboarding-autonomy, onboarding-connectors, onboarding-done, onboarding-pigeonholes.

**The wizard around a step** (`first-run.html#onboarding-address`, 1440×1000)

```text
pigeon
1
Your inbox
2
Pigeonholes
3
Connectors
4
The leash
Takes about four minutes. Ami won't send a single reply until you say so.
Sign out
STEP 1 OF 4
Where do your customers write to you?
Connect the address and Ami starts by reading, not replying.
Support address
Connect Gmail
Read and send only for this one address.
More places messages can land. Add them now or later.
Slack shared channels
Chat widget
Skip for now
```

## Screens: Settings

### account-menu

*screen.* 



Root classes: `pg-shell`.

Built from: App shell.

**the sidebar's account menu** (`tune.html#account-menu`, 1440×1000)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
account-menu: the sidebar's account menu
rename-workspace: the dialog, from the account menu
rename-workspace: the dialog, from Menu (390 px)
ami: /ami
ami: /ami (390 px)
ami: Ami paused, the switch off and Resume Ami, drawn for dec7
ami: Ami paused, the switch off and Resume Ami, drawn for dec7 (390 px)
ami: House rules, "Never offer a discount." added, drawn for dec7
ami: House rules, "Never offer a discount." added, drawn for dec7 (390 px)
ami: House rules, a rule removed with Undo, drawn for dec7
ami: House rules, a rule removed with Undo, drawn for dec7 (390 px)
ami: House rules, a rule over 200 characters refused, drawn for dec7
ami: House rules, a rule over 200 characters refused, drawn for dec7 (390 px)
pigeonhole-settings: /pigeonhole-settings
pigeonhole-settings: /pigeonhole-settings (390 px)
pigeonhole-settings: Partnerships added last, owned by Marisol, Draft only, drawn for dec7
pigeonhole-settings: Partnerships added last, owned by Marisol, Draft only, drawn for dec7 (390 px)
pigeonhole-edit: the "Edit Billing" dialog
pigeonhole-edit: the "Edit Billing" dialog (390 px)
pigeonhole-edit: the "New pigeonhole" dialog
pigeonhole-edit: the "New pigeonhole" dialog (390 px)
pigeonhole-edit: the "New pigeonhole" dialog refusing a taken name, drawn for dec7
pigeonhole-edit: the "New pigeonhole" dialog refusing a taken name, drawn for dec7 (390 px)
Skip to content
pigeon
Inbox
61
Flocks
3
Ami
6 drafts
Connectors
6 of 6
PIGEONHOLES
Edit
Bug
12
Billing
7
How-to
23
Feature request
9
Urgent
2
Needs a human
3
Kind words
5
Shooed
64
+
New pigeonhole
Ami is working
38 answered alone today. 6 drafts wait for you.
Feedback
0
WC
Wren Castellanos
Head of customers
Inbox
61 open
All
Needs you
Ami handled
Snoozed
Done
Oskar Oyelowo
10:36 AM
How do I invite a teammate?
Hi, how do I invite a teammate to our workspace?
Sent by Ami
Nell Abara
10:31 AM
I was charged twice this month
Hi, I just looked at our card statement and Bird Seed charged us twice on November 3rd. Same amount both times. Can you
Ami drafted
Cedric Quennell
10:20 AM
Different rates for weekends
We bill weekend work at a higher rate. Could the rate depend on the day?
Needs you
Bastien Gentile
10:16 AM
Remove a client
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Naomi Quiroga
10:14 AM
Add a second admin
Can another person manage billing for us?
Sent by Ami
Edda Bellweather
10:10 AM
Thanks to the whole team
Thanks to the whole team for the new invoice layout, our clients love it.
Sent by Ami
Viktor Elmgren
10:05 AM
Changing our renewal terms
Hi, our renewal is coming up on December 1st. Before we sign again we'd like to talk about a two-year term, and whether
Needs you
Ines Grimaldi
10:05 AM
Link time entries to calendar events
Can time entries be created from my calendar events?
Needs you
Chidi Kovalenko
10:02 AM
Reset my password
I forgot my password, how do I reset it?
Sent by Ami
Anders Koll
10:02 AM
Need an invoice with our VAT number
Could you add our VAT ID to the October invoice? We need it for our accountant, and the one we received does not show
Ami drafted
Hana Morikawa
9:47 AM
Switching from monthly to annual
We would like to move to annual billing. Can you tell us what the prorated amount would be for this month?
Needs you
Ines Okafor
9:40 AM
A budget alert on projects
I'd love an alert when a project reaches 80 percent of its budget.
Sent by Ami
Lior Sefton
9:40 AM
Logo paste ignored by the new editor
Cannot paste a logo into an invoice note, the new editor ignores it.
Ami drafted
Asha Ibarra
9:36 AM
Pause the timer
Is there a pause button on the timer?
Sent by Ami
Selma Valdez
9:31 AM
Track time from my phone
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Chidi Nakagawa
9:33 AM
Timesheets vanished after the sync
All of last week's timesheets are gone after the overnight sync. This is urgent, we invoice today.
Needs you
Fabio Strand
9:30 AM
Share a report with a client
How do I share a report with a client?
Sent by Ami
Naomi Rowntree
9:28 AM
Where are my exports?
I pressed Export but I cannot find the file. Where do my exports go?
Sent by Ami
Paola Benedetti
9:22 AM
Second time asking about data deletion
This is the second time I am asking about deleting our data, and nobody has answered me yet. Please write back today.
Needs you
Luz Yardley
9:20 AM
Great support
Just wanted to say your support has been wonderful.
Sent by Ami
Yusuf Rahal
9:15 AM
Receipt went to the wrong email
Our receipts still go to someone who left the company. Can you send them to our finance address instead?
Sent by Ami
Zane Yamamoto
9:05 AM
Image paste broken in the new editor
Image paste is broken in the new invoice editor.
Ami drafted
Alba Thackeray
8:55 AM
Zapier connection
Do you have a Zapier connection?
Sent by Ami
Ilse Okafor
8:52 AM
Merge two projects
We made two projects for the same client, can they be merged?
Sent by Ami
Anselm Radcliffe
8:48 AM
Set an hourly rate per project
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Saoirse Okafor
8:48 AM
Set a weekly hours reminder
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Vera Gentile
8:46 AM
Import entries from a spreadsheet
Can I import time entries from a spreadsheet?
Sent by Ami
Agnes Okonkwo
8:40 AM
Best timesheets I've used
This is the best timesheet tool I've used in ten years of freelancing.
Sent by Ami
Abel Tennant
8:35 AM
Archive a finished project
How do I archive a project that is finished?
Sent by Ami
Perrin Novak
8:15 AM
Screenshot paste does nothing in invoices
Pasting a screenshot into an invoice does nothing since the new editor.
Ami drafted
Ravi Kasprzak
8:10 AM
Per-client reports
Can you add a report that groups hours by client?
Sent by Ami
Clio Winslow
8:12 AM
Whole team locked out
Nobody on our team of 15 can sign in since 8 this morning. We have a client deadline today.
Needs you
Zora Faulkner
8:05 AM
Invoice PDF cuts off the last line
The last line item is cut off in the PDF of our latest invoice.
Needs you
Elodie Sandoval
8:00 AM
Thank you for the quick answer
Thank you for the quick answer yesterday, it fixed everything.
Sent by Ami
Calla Rowntree
7:57 AM
Edit a time entry
I logged hours on the wrong day, can I edit the entry?
Sent by Ami
Jarek Strand
7:51 AM
Send an invoice to a client
How do I send an invoice to one of my clients?
Sent by Ami
Cedric Yamamoto
7:30 AM
Recurring invoices
Is there a way to set up an invoice that repeats every month?
Sent by Ami
Eero Salazar
7:20 AM
Can't paste images into invoices
Can't paste images into invoices
Ami drafted
Hallie Grimaldi
7:15 AM
You saved my launch
You saved my launch. The invoice fix came exactly when we needed it, thank you!
Sent by Ami
Yara Rowntree
7:03 AM
Download all my invoices
How can I download every invoice from this year?
Sent by Ami
Bastien Fenwick
6:50 AM
Invoice reminders by text message
Could invoices send a reminder by text message as well as email?
Sent by Ami
Emre Dunmore
6:33 AM
Rename a project
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Pablo Kettering
6:19 AM
Change the invoice currency
Can invoices be in euros instead of dollars?
Sent by Ami
Otti Tennant
6:13 AM
Add a tax rate to invoices
Where can I add tax to my invoices?
Sent by Ami
Linnea Ibarra
6:05 AM
Do you integrate with Jira?
Do you integrate with Jira? We track all our work there.
Sent by Ami
Bryn Yardley
5:58 AM
Change my email
How do I change the email address on my account?
Sent by Ami
Camille Duret
Yesterday
Do you offer a nonprofit discount?
We are a small nonprofit and wondered whether there is a discount for organizations like ours.
Needs you
Cosima Grimaldi
Yesterday
Team timesheet approvals
Could a manager approve timesheets before they go on an invoice?
Sent by Ami
Sunniva Abernathy
Yesterday
Timer keeps running after I stop it
I pressed stop on the timer and it kept counting for another hour.
Needs you
Emeka Nwosu
Yesterday
Can you fill in our security questionnaire?
Our procurement team needs a completed security questionnaire before we can renew. Can you fill in the attached form?
Needs you
Show more
How do I invite a teammate?
How-to
Sorted by Ami, 95% sure
Done
Snooze
Move
Oskar Oyelowo
10:36 AM via Gmail
Hi, how do I invite a teammate to our workspace?
Ami
10:38 AM
Hi Oskar, in Bird Seed open Settings, then People, and choose Add a person. They get an email and join with one click.
Ami answered this
If nothing else is needed, mark it done. It opens again if Oskar Oyelowo writes back.
Mark done
Write the reply
Ask Ami for a starting point
OO
Oskar Oyelowo
oskar.oyelowo@mailoskaroyelo.example
Plan
Not checked yet
Customer since
Not checked yet
Conversations
1
Last rating
None yet
WREN CASTELLANOS
Bird Seed
Team
Billing
Replay setup
Rename workspace
Sign out
```

### ami

*screen.* 



Root classes: `pg-shell`.

Built from: App shell.

**/ami** (`tune.html#ami`, 1440×1000)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
account-menu: the sidebar's account menu
rename-workspace: the dialog, from the account menu
rename-workspace: the dialog, from Menu (390 px)
ami: /ami
ami: /ami (390 px)
ami: Ami paused, the switch off and Resume Ami, drawn for dec7
ami: Ami paused, the switch off and Resume Ami, drawn for dec7 (390 px)
ami: House rules, "Never offer a discount." added, drawn for dec7
ami: House rules, "Never offer a discount." added, drawn for dec7 (390 px)
ami: House rules, a rule removed with Undo, drawn for dec7
ami: House rules, a rule removed with Undo, drawn for dec7 (390 px)
ami: House rules, a rule over 200 characters refused, drawn for dec7
ami: House rules, a rule over 200 characters refused, drawn for dec7 (390 px)
pigeonhole-settings: /pigeonhole-settings
pigeonhole-settings: /pigeonhole-settings (390 px)
pigeonhole-settings: Partnerships added last, owned by Marisol, Draft only, drawn for dec7
pigeonhole-settings: Partnerships added last, owned by Marisol, Draft only, drawn for dec7 (390 px)
pigeonhole-edit: the "Edit Billing" dialog
pigeonhole-edit: the "Edit Billing" dialog (390 px)
pigeonhole-edit: the "New pigeonhole" dialog
pigeonhole-edit: the "New pigeonhole" dialog (390 px)
pigeonhole-edit: the "New pigeonhole" dialog refusing a taken name, drawn for dec7
pigeonhole-edit: the "New pigeonhole" dialog refusing a taken name, drawn for dec7 (390 px)
Skip to content
pigeon
Inbox
61
Flocks
3
Ami
6 drafts
Connectors
6 of 6
PIGEONHOLES
Edit
Bug
12
Billing
7
How-to
23
Feature request
9
Urgent
2
Needs a human
3
Kind words
5
Shooed
64
+
New pigeonhole
Ami is working
38 answered alone today. 6 drafts wait for you.
Feedback
0
WC
Wren Castellanos
Head of customers
Ami
Your agent. On duty since 6:00 AM this morning, and not complaining.
Pause Ami
38
answered alone today
14
drafted for a person to approve
6
handed to a human, with notes
2 min
typical time to first reply
What Ami did this morning
Every step is logged
10:42 AM
Drafted a refund reply for Nell Abara
Found a duplicate $58.00 charge in Stripe.
Waiting for approval
10:38 AM
Answered "How do I invite a teammate?"
Used the Notion page on seats and invites.
Sent alone
10:21 AM
Matched a new export complaint to #212
Same Safari export failure as 40 earlier messages.
Added to a flock
10:05 AM
Passed a contract question to a person
House rule: legal topics go to a human.
Handed to Wren
9:47 AM
Drafted a plan change for Hana Morikawa
Monthly to annual, with the prorated amount.
Waiting for approval
9:30 AM
Answered "Where are my exports?"
Linked the Downloads page and the flock update.
Sent alone
9:12 AM
Shooed 11 cold sales pitches
None of them reached the inbox.
Sent alone
Autonomy, by pigeonhole
Bug
Draft
Ask first
Send
Billing
Draft
Ask first
Send
How-to
Draft
Ask first
Send
Feature request
Draft
Ask first
Send
Urgent
Draft
Ask first
Send
What Ami can read and do
Notion
142 pages, synced just now
Past replies
Learns your tone from the team
Stripe
Read charges, refund up to $200
GitHub
Read pull requests, open and link issues
Slack
Read shared channels, post in #support
Gmail
Send as support@birdseed.example
Manage connectors
House rules
Never promise a date for a fix.Remove
Anything legal or about contracts goes to a human.Remove
If someone is upset twice, hand over and say so.Remove
Add a rule in plain words
```

**/ami (390 px)** (`tune.html#ami-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
account-menu: the sidebar's account menu
rename-workspace: the dialog, from the account menu
rename-workspace: the dialog, from Menu (390 px)
ami: /ami
ami: /ami (390 px)
ami: Ami paused, the switch off and Resume Ami, drawn for dec7
ami: Ami paused, the switch off and Resume Ami, drawn for dec7 (390 px)
ami: House rules, "Never offer a discount." added, drawn for dec7
ami: House rules, "Never offer a discount." added, drawn for dec7 (390 px)
ami: House rules, a rule removed with Undo, drawn for dec7
ami: House rules, a rule removed with Undo, drawn for dec7 (390 px)
ami: House rules, a rule over 200 characters refused, drawn for dec7
ami: House rules, a rule over 200 characters refused, drawn for dec7 (390 px)
pigeonhole-settings: /pigeonhole-settings
pigeonhole-settings: /pigeonhole-settings (390 px)
pigeonhole-settings: Partnerships added last, owned by Marisol, Draft only, drawn for dec7
pigeonhole-settings: Partnerships added last, owned by Marisol, Draft only, drawn for dec7 (390 px)
pigeonhole-edit: the "Edit Billing" dialog
pigeonhole-edit: the "Edit Billing" dialog (390 px)
pigeonhole-edit: the "New pigeonhole" dialog
pigeonhole-edit: the "New pigeonhole" dialog (390 px)
pigeonhole-edit: the "New pigeonhole" dialog refusing a taken name, drawn for dec7
pigeonhole-edit: the "New pigeonhole" dialog refusing a taken name, drawn for dec7 (390 px)
Skip to content
Pages
Ami
Your agent. On duty since 6:00 AM this morning, and not complaining.
Pause Ami
38
answered alone today
14
drafted for a person to approve
6
handed to a human, with notes
2 min
typical time to first reply
What Ami did this morning
Every step is logged
10:42 AM
Drafted a refund reply for Nell Abara
Found a duplicate $58.00 charge in Stripe.
Waiting for approval
10:38 AM
Answered "How do I invite a teammate?"
Used the Notion page on seats and invites.
Sent alone
10:21 AM
Matched a new export complaint to #212
Same Safari export failure as 40 earlier messages.
Added to a flock
10:05 AM
Passed a contract question to a person
House rule: legal topics go to a human.
Handed to Wren
9:47 AM
Drafted a plan change for Hana Morikawa
Monthly to annual, with the prorated amount.
Waiting for approval
9:30 AM
Answered "Where are my exports?"
Linked the Downloads page and the flock update.
Sent alone
9:12 AM
Shooed 11 cold sales pitches
None of them reached the inbox.
Sent alone
Autonomy, by pigeonhole
Bug
Draft
Ask first
Send
Billing
Draft
Ask first
Send
How-to
Draft
Ask first
Send
Feature request
Draft
Ask first
Send
Urgent
Draft
Ask first
Send
What Ami can read and do
Notion
142 pages, synced just now
Past replies
Learns your tone from the team
Stripe
Read charges, refund up to $200
GitHub
Read pull requests, open and link issues
Slack
Read shared channels, post in #support
Gmail
Send as support@birdseed.example
Manage connectors
House rules
Never promise a date for a fix.Remove
Anything legal or about contracts goes to a human.Remove
If someone is upset twice, hand over and say so.Remove
Add a rule in plain words
Find
conversations, messages, pages
Menu
```

### pigeonhole-edit

*screen.* 



Root classes: `pg-shell`.

Built from: App shell.

**the "Edit Billing" dialog** (`tune.html#pigeonhole-edit`, 1440×1000)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
account-menu: the sidebar's account menu
rename-workspace: the dialog, from the account menu
rename-workspace: the dialog, from Menu (390 px)
ami: /ami
ami: /ami (390 px)
ami: Ami paused, the switch off and Resume Ami, drawn for dec7
ami: Ami paused, the switch off and Resume Ami, drawn for dec7 (390 px)
ami: House rules, "Never offer a discount." added, drawn for dec7
ami: House rules, "Never offer a discount." added, drawn for dec7 (390 px)
ami: House rules, a rule removed with Undo, drawn for dec7
ami: House rules, a rule removed with Undo, drawn for dec7 (390 px)
ami: House rules, a rule over 200 characters refused, drawn for dec7
ami: House rules, a rule over 200 characters refused, drawn for dec7 (390 px)
pigeonhole-settings: /pigeonhole-settings
pigeonhole-settings: /pigeonhole-settings (390 px)
pigeonhole-settings: Partnerships added last, owned by Marisol, Draft only, drawn for dec7
pigeonhole-settings: Partnerships added last, owned by Marisol, Draft only, drawn for dec7 (390 px)
pigeonhole-edit: the "Edit Billing" dialog
pigeonhole-edit: the "Edit Billing" dialog (390 px)
pigeonhole-edit: the "New pigeonhole" dialog
pigeonhole-edit: the "New pigeonhole" dialog (390 px)
pigeonhole-edit: the "New pigeonhole" dialog refusing a taken name, drawn for dec7
pigeonhole-edit: the "New pigeonhole" dialog refusing a taken name, drawn for dec7 (390 px)
Skip to content
pigeon
Inbox
61
Flocks
3
Ami
6 drafts
Connectors
6 of 6
PIGEONHOLES
Editing
Bug
12
Billing
7
How-to
23
Feature request
9
Urgent
2
Needs a human
3
Kind words
5
Shooed
64
+
New pigeonhole
Feedback
0
WC
Wren Castellanos
Head of customers
Pigeonholes
Describe each one in plain words. Ami sorts by the description, so changing the words changes the sorting.
New pigeonhole
Ami suggests a new pigeonhole: Partnerships
11 messages filed under How-to this month were really partnership pitches. They'd be better off with Marisol.
Add it
No thanks
Bug
Something in the product is broken or behaving wrongly.
Goes to
Kwame
Ask first
Billing
Charges, invoices, refunds, plans, and seats.
Goes to
Wren
Ask first
How-to
Someone wants to know how to do a thing that already exists.
Goes to
Ami
Send
Feature request
Someone wants a thing that does not exist yet.
Goes to
Marisol
Send
Urgent
A whole team is blocked, or data may be at risk.
Goes to
Ingrid, by page
Draft only
Needs a human
Contracts, legal questions, or anyone upset twice.
Goes to
Wren
Never Ami
Kind words
Thanks and praise. Shared in the #wins channel in Slack.
Goes to
Everyone
Send
Shooed
Spam and cold sales pitches. Nobody is notified.
Goes to
Nobody
No reply
+
New pigeonhole
Try the sorting
Pick a message and see where it would land, and why.
"My card was charged twice this month."
"The export button does nothing in Safari."
"Do you integrate with Jira?"
OR TYPE A MESSAGE
Try it
WOULD LAND IN
Billing
It mentions a charge and a card, and asks for money back.
Ami checks Stripe, drafts a reply, and asks Wren before sending.
Edit Billing
Name
A word or two your team already says, like Billing.
Description
45 of 200
Ami sorts by this description, so changing the words changes the sorting.
Goes to
Wren
Marisol
Ingrid
Kwame
Teo
Ami
Everyone
Nobody
Wren is assigned each new conversation here.
Draft only
Ask first
Send
Ami sends after one tap of approval.
Pick it while you are still checking Ami's replies here.
Save pigeonhole
Cancel
```

**the "Edit Billing" dialog (390 px)** (`tune.html#pigeonhole-edit-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
account-menu: the sidebar's account menu
rename-workspace: the dialog, from the account menu
rename-workspace: the dialog, from Menu (390 px)
ami: /ami
ami: /ami (390 px)
ami: Ami paused, the switch off and Resume Ami, drawn for dec7
ami: Ami paused, the switch off and Resume Ami, drawn for dec7 (390 px)
ami: House rules, "Never offer a discount." added, drawn for dec7
ami: House rules, "Never offer a discount." added, drawn for dec7 (390 px)
ami: House rules, a rule removed with Undo, drawn for dec7
ami: House rules, a rule removed with Undo, drawn for dec7 (390 px)
ami: House rules, a rule over 200 characters refused, drawn for dec7
ami: House rules, a rule over 200 characters refused, drawn for dec7 (390 px)
pigeonhole-settings: /pigeonhole-settings
pigeonhole-settings: /pigeonhole-settings (390 px)
pigeonhole-settings: Partnerships added last, owned by Marisol, Draft only, drawn for dec7
pigeonhole-settings: Partnerships added last, owned by Marisol, Draft only, drawn for dec7 (390 px)
pigeonhole-edit: the "Edit Billing" dialog
pigeonhole-edit: the "Edit Billing" dialog (390 px)
pigeonhole-edit: the "New pigeonhole" dialog
pigeonhole-edit: the "New pigeonhole" dialog (390 px)
pigeonhole-edit: the "New pigeonhole" dialog refusing a taken name, drawn for dec7
pigeonhole-edit: the "New pigeonhole" dialog refusing a taken name, drawn for dec7 (390 px)
Skip to content
Pages
Pigeonholes
Describe each one in plain words. Ami sorts by the description, so changing the words changes the sorting.
New pigeonhole
Ami suggests a new pigeonhole: Partnerships
11 messages filed under How-to this month were really partnership pitches. They'd be better off with Marisol.
Add it
No thanks
Bug
Something in the product is broken or behaving wrongly.
Goes to
Kwame
Ask first
Billing
Charges, invoices, refunds, plans, and seats.
Goes to
Wren
Ask first
How-to
Someone wants to know how to do a thing that already exists.
Goes to
Ami
Send
Feature request
Someone wants a thing that does not exist yet.
Goes to
Marisol
Send
Urgent
A whole team is blocked, or data may be at risk.
Goes to
Ingrid, by page
Draft only
Needs a human
Contracts, legal questions, or anyone upset twice.
Goes to
Wren
Never Ami
Kind words
Thanks and praise. Shared in the #wins channel in Slack.
Goes to
Everyone
Send
Shooed
Spam and cold sales pitches. Nobody is notified.
Goes to
Nobody
No reply
+
New pigeonhole
Try the sorting
Pick a message and see where it would land, and why.
"My card was charged twice this month."
"The export button does nothing in Safari."
"Do you integrate with Jira?"
OR TYPE A MESSAGE
Try it
WOULD LAND IN
Billing
It mentions a charge and a card, and asks for money back.
Ami checks Stripe, drafts a reply, and asks Wren before sending.
Find
conversations, messages, pages
Menu
Edit Billing
Name
A word or two your team already says, like Billing.
Description
45 of 200
Ami sorts by this description, so changing the words changes the sorting.
Goes to
Wren
Marisol
Ingrid
Kwame
Teo
Ami
Everyone
Nobody
Wren is assigned each new conversation here.
Draft only
Ask first
Send
Ami sends after one tap of approval.
Pick it while you are still checking Ami's replies here.
Save pigeonhole
Cancel
```

### pigeonhole-settings

*screen.* 



Root classes: `pg-shell`.

Built from: App shell.

**/pigeonhole-settings** (`tune.html#pigeonhole-settings`, 1440×1000)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
account-menu: the sidebar's account menu
rename-workspace: the dialog, from the account menu
rename-workspace: the dialog, from Menu (390 px)
ami: /ami
ami: /ami (390 px)
ami: Ami paused, the switch off and Resume Ami, drawn for dec7
ami: Ami paused, the switch off and Resume Ami, drawn for dec7 (390 px)
ami: House rules, "Never offer a discount." added, drawn for dec7
ami: House rules, "Never offer a discount." added, drawn for dec7 (390 px)
ami: House rules, a rule removed with Undo, drawn for dec7
ami: House rules, a rule removed with Undo, drawn for dec7 (390 px)
ami: House rules, a rule over 200 characters refused, drawn for dec7
ami: House rules, a rule over 200 characters refused, drawn for dec7 (390 px)
pigeonhole-settings: /pigeonhole-settings
pigeonhole-settings: /pigeonhole-settings (390 px)
pigeonhole-settings: Partnerships added last, owned by Marisol, Draft only, drawn for dec7
pigeonhole-settings: Partnerships added last, owned by Marisol, Draft only, drawn for dec7 (390 px)
pigeonhole-edit: the "Edit Billing" dialog
pigeonhole-edit: the "Edit Billing" dialog (390 px)
pigeonhole-edit: the "New pigeonhole" dialog
pigeonhole-edit: the "New pigeonhole" dialog (390 px)
pigeonhole-edit: the "New pigeonhole" dialog refusing a taken name, drawn for dec7
pigeonhole-edit: the "New pigeonhole" dialog refusing a taken name, drawn for dec7 (390 px)
Skip to content
pigeon
Inbox
61
Flocks
3
Ami
6 drafts
Connectors
6 of 6
PIGEONHOLES
Editing
Bug
12
Billing
7
How-to
23
Feature request
9
Urgent
2
Needs a human
3
Kind words
5
Shooed
64
+
New pigeonhole
Feedback
0
WC
Wren Castellanos
Head of customers
Pigeonholes
Describe each one in plain words. Ami sorts by the description, so changing the words changes the sorting.
New pigeonhole
Ami suggests a new pigeonhole: Partnerships
11 messages filed under How-to this month were really partnership pitches. They'd be better off with Marisol.
Add it
No thanks
Bug
Something in the product is broken or behaving wrongly.
Goes to
Kwame
Ask first
Billing
Charges, invoices, refunds, plans, and seats.
Goes to
Wren
Ask first
How-to
Someone wants to know how to do a thing that already exists.
Goes to
Ami
Send
Feature request
Someone wants a thing that does not exist yet.
Goes to
Marisol
Send
Urgent
A whole team is blocked, or data may be at risk.
Goes to
Ingrid, by page
Draft only
Needs a human
Contracts, legal questions, or anyone upset twice.
Goes to
Wren
Never Ami
Kind words
Thanks and praise. Shared in the #wins channel in Slack.
Goes to
Everyone
Send
Shooed
Spam and cold sales pitches. Nobody is notified.
Goes to
Nobody
No reply
+
New pigeonhole
Try the sorting
Pick a message and see where it would land, and why.
"My card was charged twice this month."
"The export button does nothing in Safari."
"Do you integrate with Jira?"
OR TYPE A MESSAGE
Try it
WOULD LAND IN
Billing
It mentions a charge and a card, and asks for money back.
Ami checks Stripe, drafts a reply, and asks Wren before sending.
```

**/pigeonhole-settings (390 px)** (`tune.html#pigeonhole-settings-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
account-menu: the sidebar's account menu
rename-workspace: the dialog, from the account menu
rename-workspace: the dialog, from Menu (390 px)
ami: /ami
ami: /ami (390 px)
ami: Ami paused, the switch off and Resume Ami, drawn for dec7
ami: Ami paused, the switch off and Resume Ami, drawn for dec7 (390 px)
ami: House rules, "Never offer a discount." added, drawn for dec7
ami: House rules, "Never offer a discount." added, drawn for dec7 (390 px)
ami: House rules, a rule removed with Undo, drawn for dec7
ami: House rules, a rule removed with Undo, drawn for dec7 (390 px)
ami: House rules, a rule over 200 characters refused, drawn for dec7
ami: House rules, a rule over 200 characters refused, drawn for dec7 (390 px)
pigeonhole-settings: /pigeonhole-settings
pigeonhole-settings: /pigeonhole-settings (390 px)
pigeonhole-settings: Partnerships added last, owned by Marisol, Draft only, drawn for dec7
pigeonhole-settings: Partnerships added last, owned by Marisol, Draft only, drawn for dec7 (390 px)
pigeonhole-edit: the "Edit Billing" dialog
pigeonhole-edit: the "Edit Billing" dialog (390 px)
pigeonhole-edit: the "New pigeonhole" dialog
pigeonhole-edit: the "New pigeonhole" dialog (390 px)
pigeonhole-edit: the "New pigeonhole" dialog refusing a taken name, drawn for dec7
pigeonhole-edit: the "New pigeonhole" dialog refusing a taken name, drawn for dec7 (390 px)
Skip to content
Pages
Pigeonholes
Describe each one in plain words. Ami sorts by the description, so changing the words changes the sorting.
New pigeonhole
Ami suggests a new pigeonhole: Partnerships
11 messages filed under How-to this month were really partnership pitches. They'd be better off with Marisol.
Add it
No thanks
Bug
Something in the product is broken or behaving wrongly.
Goes to
Kwame
Ask first
Billing
Charges, invoices, refunds, plans, and seats.
Goes to
Wren
Ask first
How-to
Someone wants to know how to do a thing that already exists.
Goes to
Ami
Send
Feature request
Someone wants a thing that does not exist yet.
Goes to
Marisol
Send
Urgent
A whole team is blocked, or data may be at risk.
Goes to
Ingrid, by page
Draft only
Needs a human
Contracts, legal questions, or anyone upset twice.
Goes to
Wren
Never Ami
Kind words
Thanks and praise. Shared in the #wins channel in Slack.
Goes to
Everyone
Send
Shooed
Spam and cold sales pitches. Nobody is notified.
Goes to
Nobody
No reply
+
New pigeonhole
Try the sorting
Pick a message and see where it would land, and why.
"My card was charged twice this month."
"The export button does nothing in Safari."
"Do you integrate with Jira?"
OR TYPE A MESSAGE
Try it
WOULD LAND IN
Billing
It mentions a charge and a card, and asks for money back.
Ami checks Stripe, drafts a reply, and asks Wren before sending.
Find
conversations, messages, pages
Menu
```

### rename-workspace

*screen.* 



Root classes: `pg-shell`.

Built from: App shell.

**the dialog, from the account menu** (`tune.html#rename-workspace`, 1440×1000)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
account-menu: the sidebar's account menu
rename-workspace: the dialog, from the account menu
rename-workspace: the dialog, from Menu (390 px)
ami: /ami
ami: /ami (390 px)
ami: Ami paused, the switch off and Resume Ami, drawn for dec7
ami: Ami paused, the switch off and Resume Ami, drawn for dec7 (390 px)
ami: House rules, "Never offer a discount." added, drawn for dec7
ami: House rules, "Never offer a discount." added, drawn for dec7 (390 px)
ami: House rules, a rule removed with Undo, drawn for dec7
ami: House rules, a rule removed with Undo, drawn for dec7 (390 px)
ami: House rules, a rule over 200 characters refused, drawn for dec7
ami: House rules, a rule over 200 characters refused, drawn for dec7 (390 px)
pigeonhole-settings: /pigeonhole-settings
pigeonhole-settings: /pigeonhole-settings (390 px)
pigeonhole-settings: Partnerships added last, owned by Marisol, Draft only, drawn for dec7
pigeonhole-settings: Partnerships added last, owned by Marisol, Draft only, drawn for dec7 (390 px)
pigeonhole-edit: the "Edit Billing" dialog
pigeonhole-edit: the "Edit Billing" dialog (390 px)
pigeonhole-edit: the "New pigeonhole" dialog
pigeonhole-edit: the "New pigeonhole" dialog (390 px)
pigeonhole-edit: the "New pigeonhole" dialog refusing a taken name, drawn for dec7
pigeonhole-edit: the "New pigeonhole" dialog refusing a taken name, drawn for dec7 (390 px)
Skip to content
pigeon
Inbox
61
Flocks
3
Ami
6 drafts
Connectors
6 of 6
PIGEONHOLES
Edit
Bug
12
Billing
7
How-to
23
Feature request
9
Urgent
2
Needs a human
3
Kind words
5
Shooed
64
+
New pigeonhole
Ami is working
38 answered alone today. 6 drafts wait for you.
Feedback
0
WC
Wren Castellanos
Head of customers
Inbox
61 open
All
Needs you
Ami handled
Snoozed
Done
Oskar Oyelowo
10:36 AM
How do I invite a teammate?
Hi, how do I invite a teammate to our workspace?
Sent by Ami
Nell Abara
10:31 AM
I was charged twice this month
Hi, I just looked at our card statement and Bird Seed charged us twice on November 3rd. Same amount both times. Can you
Ami drafted
Cedric Quennell
10:20 AM
Different rates for weekends
We bill weekend work at a higher rate. Could the rate depend on the day?
Needs you
Bastien Gentile
10:16 AM
Remove a client
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Naomi Quiroga
10:14 AM
Add a second admin
Can another person manage billing for us?
Sent by Ami
Edda Bellweather
10:10 AM
Thanks to the whole team
Thanks to the whole team for the new invoice layout, our clients love it.
Sent by Ami
Viktor Elmgren
10:05 AM
Changing our renewal terms
Hi, our renewal is coming up on December 1st. Before we sign again we'd like to talk about a two-year term, and whether
Needs you
Ines Grimaldi
10:05 AM
Link time entries to calendar events
Can time entries be created from my calendar events?
Needs you
Chidi Kovalenko
10:02 AM
Reset my password
I forgot my password, how do I reset it?
Sent by Ami
Anders Koll
10:02 AM
Need an invoice with our VAT number
Could you add our VAT ID to the October invoice? We need it for our accountant, and the one we received does not show
Ami drafted
Hana Morikawa
9:47 AM
Switching from monthly to annual
We would like to move to annual billing. Can you tell us what the prorated amount would be for this month?
Needs you
Ines Okafor
9:40 AM
A budget alert on projects
I'd love an alert when a project reaches 80 percent of its budget.
Sent by Ami
Lior Sefton
9:40 AM
Logo paste ignored by the new editor
Cannot paste a logo into an invoice note, the new editor ignores it.
Ami drafted
Asha Ibarra
9:36 AM
Pause the timer
Is there a pause button on the timer?
Sent by Ami
Selma Valdez
9:31 AM
Track time from my phone
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Chidi Nakagawa
9:33 AM
Timesheets vanished after the sync
All of last week's timesheets are gone after the overnight sync. This is urgent, we invoice today.
Needs you
Fabio Strand
9:30 AM
Share a report with a client
How do I share a report with a client?
Sent by Ami
Naomi Rowntree
9:28 AM
Where are my exports?
I pressed Export but I cannot find the file. Where do my exports go?
Sent by Ami
Paola Benedetti
9:22 AM
Second time asking about data deletion
This is the second time I am asking about deleting our data, and nobody has answered me yet. Please write back today.
Needs you
Luz Yardley
9:20 AM
Great support
Just wanted to say your support has been wonderful.
Sent by Ami
Yusuf Rahal
9:15 AM
Receipt went to the wrong email
Our receipts still go to someone who left the company. Can you send them to our finance address instead?
Sent by Ami
Zane Yamamoto
9:05 AM
Image paste broken in the new editor
Image paste is broken in the new invoice editor.
Ami drafted
Alba Thackeray
8:55 AM
Zapier connection
Do you have a Zapier connection?
Sent by Ami
Ilse Okafor
8:52 AM
Merge two projects
We made two projects for the same client, can they be merged?
Sent by Ami
Anselm Radcliffe
8:48 AM
Set an hourly rate per project
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Saoirse Okafor
8:48 AM
Set a weekly hours reminder
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Vera Gentile
8:46 AM
Import entries from a spreadsheet
Can I import time entries from a spreadsheet?
Sent by Ami
Agnes Okonkwo
8:40 AM
Best timesheets I've used
This is the best timesheet tool I've used in ten years of freelancing.
Sent by Ami
Abel Tennant
8:35 AM
Archive a finished project
How do I archive a project that is finished?
Sent by Ami
Perrin Novak
8:15 AM
Screenshot paste does nothing in invoices
Pasting a screenshot into an invoice does nothing since the new editor.
Ami drafted
Ravi Kasprzak
8:10 AM
Per-client reports
Can you add a report that groups hours by client?
Sent by Ami
Clio Winslow
8:12 AM
Whole team locked out
Nobody on our team of 15 can sign in since 8 this morning. We have a client deadline today.
Needs you
Zora Faulkner
8:05 AM
Invoice PDF cuts off the last line
The last line item is cut off in the PDF of our latest invoice.
Needs you
Elodie Sandoval
8:00 AM
Thank you for the quick answer
Thank you for the quick answer yesterday, it fixed everything.
Sent by Ami
Calla Rowntree
7:57 AM
Edit a time entry
I logged hours on the wrong day, can I edit the entry?
Sent by Ami
Jarek Strand
7:51 AM
Send an invoice to a client
How do I send an invoice to one of my clients?
Sent by Ami
Cedric Yamamoto
7:30 AM
Recurring invoices
Is there a way to set up an invoice that repeats every month?
Sent by Ami
Eero Salazar
7:20 AM
Can't paste images into invoices
Can't paste images into invoices
Ami drafted
Hallie Grimaldi
7:15 AM
You saved my launch
You saved my launch. The invoice fix came exactly when we needed it, thank you!
Sent by Ami
Yara Rowntree
7:03 AM
Download all my invoices
How can I download every invoice from this year?
Sent by Ami
Bastien Fenwick
6:50 AM
Invoice reminders by text message
Could invoices send a reminder by text message as well as email?
Sent by Ami
Emre Dunmore
6:33 AM
Rename a project
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Pablo Kettering
6:19 AM
Change the invoice currency
Can invoices be in euros instead of dollars?
Sent by Ami
Otti Tennant
6:13 AM
Add a tax rate to invoices
Where can I add tax to my invoices?
Sent by Ami
Linnea Ibarra
6:05 AM
Do you integrate with Jira?
Do you integrate with Jira? We track all our work there.
Sent by Ami
Bryn Yardley
5:58 AM
Change my email
How do I change the email address on my account?
Sent by Ami
Camille Duret
Yesterday
Do you offer a nonprofit discount?
We are a small nonprofit and wondered whether there is a discount for organizations like ours.
Needs you
Cosima Grimaldi
Yesterday
Team timesheet approvals
Could a manager approve timesheets before they go on an invoice?
Sent by Ami
Sunniva Abernathy
Yesterday
Timer keeps running after I stop it
I pressed stop on the timer and it kept counting for another hour.
Needs you
Emeka Nwosu
Yesterday
Can you fill in our security questionnaire?
Our procurement team needs a completed security questionnaire before we can renew. Can you fill in the attached form?
Needs you
Show more
How do I invite a teammate?
How-to
Sorted by Ami, 95% sure
Done
Snooze
Move
Oskar Oyelowo
10:36 AM via Gmail
Hi, how do I invite a teammate to our workspace?
Ami
10:38 AM
Hi Oskar, in Bird Seed open Settings, then People, and choose Add a person. They get an email and join with one click.
Ami answered this
If nothing else is needed, mark it done. It opens again if Oskar Oyelowo writes back.
Mark done
Write the reply
Ask Ami for a starting point
OO
Oskar Oyelowo
oskar.oyelowo@mailoskaroyelo.example
Plan
Not checked yet
Customer since
Not checked yet
Conversations
1
Last rating
None yet
Rename workspace
Workspace name
Save name
Cancel
```

**the dialog, from Menu (390 px)** (`tune.html#rename-workspace-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
account-menu: the sidebar's account menu
rename-workspace: the dialog, from the account menu
rename-workspace: the dialog, from Menu (390 px)
ami: /ami
ami: /ami (390 px)
ami: Ami paused, the switch off and Resume Ami, drawn for dec7
ami: Ami paused, the switch off and Resume Ami, drawn for dec7 (390 px)
ami: House rules, "Never offer a discount." added, drawn for dec7
ami: House rules, "Never offer a discount." added, drawn for dec7 (390 px)
ami: House rules, a rule removed with Undo, drawn for dec7
ami: House rules, a rule removed with Undo, drawn for dec7 (390 px)
ami: House rules, a rule over 200 characters refused, drawn for dec7
ami: House rules, a rule over 200 characters refused, drawn for dec7 (390 px)
pigeonhole-settings: /pigeonhole-settings
pigeonhole-settings: /pigeonhole-settings (390 px)
pigeonhole-settings: Partnerships added last, owned by Marisol, Draft only, drawn for dec7
pigeonhole-settings: Partnerships added last, owned by Marisol, Draft only, drawn for dec7 (390 px)
pigeonhole-edit: the "Edit Billing" dialog
pigeonhole-edit: the "Edit Billing" dialog (390 px)
pigeonhole-edit: the "New pigeonhole" dialog
pigeonhole-edit: the "New pigeonhole" dialog (390 px)
pigeonhole-edit: the "New pigeonhole" dialog refusing a taken name, drawn for dec7
pigeonhole-edit: the "New pigeonhole" dialog refusing a taken name, drawn for dec7 (390 px)
Skip to content
Pages
Inbox
61 open
All
Needs you
Ami handled
Snoozed
Done
Oskar Oyelowo
10:36 AM
How do I invite a teammate?
Hi, how do I invite a teammate to our workspace?
Sent by Ami
Nell Abara
10:31 AM
I was charged twice this month
Hi, I just looked at our card statement and Bird Seed charged us twice on November 3rd. Same amount both times. Can you
Ami drafted
Cedric Quennell
10:20 AM
Different rates for weekends
We bill weekend work at a higher rate. Could the rate depend on the day?
Needs you
Bastien Gentile
10:16 AM
Remove a client
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Naomi Quiroga
10:14 AM
Add a second admin
Can another person manage billing for us?
Sent by Ami
Edda Bellweather
10:10 AM
Thanks to the whole team
Thanks to the whole team for the new invoice layout, our clients love it.
Sent by Ami
Viktor Elmgren
10:05 AM
Changing our renewal terms
Hi, our renewal is coming up on December 1st. Before we sign again we'd like to talk about a two-year term, and whether
Needs you
Ines Grimaldi
10:05 AM
Link time entries to calendar events
Can time entries be created from my calendar events?
Needs you
Chidi Kovalenko
10:02 AM
Reset my password
I forgot my password, how do I reset it?
Sent by Ami
Anders Koll
10:02 AM
Need an invoice with our VAT number
Could you add our VAT ID to the October invoice? We need it for our accountant, and the one we received does not show
Ami drafted
Hana Morikawa
9:47 AM
Switching from monthly to annual
We would like to move to annual billing. Can you tell us what the prorated amount would be for this month?
Needs you
Ines Okafor
9:40 AM
A budget alert on projects
I'd love an alert when a project reaches 80 percent of its budget.
Sent by Ami
Lior Sefton
9:40 AM
Logo paste ignored by the new editor
Cannot paste a logo into an invoice note, the new editor ignores it.
Ami drafted
Asha Ibarra
9:36 AM
Pause the timer
Is there a pause button on the timer?
Sent by Ami
Selma Valdez
9:31 AM
Track time from my phone
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Chidi Nakagawa
9:33 AM
Timesheets vanished after the sync
All of last week's timesheets are gone after the overnight sync. This is urgent, we invoice today.
Needs you
Fabio Strand
9:30 AM
Share a report with a client
How do I share a report with a client?
Sent by Ami
Naomi Rowntree
9:28 AM
Where are my exports?
I pressed Export but I cannot find the file. Where do my exports go?
Sent by Ami
Paola Benedetti
9:22 AM
Second time asking about data deletion
This is the second time I am asking about deleting our data, and nobody has answered me yet. Please write back today.
Needs you
Luz Yardley
9:20 AM
Great support
Just wanted to say your support has been wonderful.
Sent by Ami
Yusuf Rahal
9:15 AM
Receipt went to the wrong email
Our receipts still go to someone who left the company. Can you send them to our finance address instead?
Sent by Ami
Zane Yamamoto
9:05 AM
Image paste broken in the new editor
Image paste is broken in the new invoice editor.
Ami drafted
Alba Thackeray
8:55 AM
Zapier connection
Do you have a Zapier connection?
Sent by Ami
Ilse Okafor
8:52 AM
Merge two projects
We made two projects for the same client, can they be merged?
Sent by Ami
Anselm Radcliffe
8:48 AM
Set an hourly rate per project
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Saoirse Okafor
8:48 AM
Set a weekly hours reminder
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Vera Gentile
8:46 AM
Import entries from a spreadsheet
Can I import time entries from a spreadsheet?
Sent by Ami
Agnes Okonkwo
8:40 AM
Best timesheets I've used
This is the best timesheet tool I've used in ten years of freelancing.
Sent by Ami
Abel Tennant
8:35 AM
Archive a finished project
How do I archive a project that is finished?
Sent by Ami
Perrin Novak
8:15 AM
Screenshot paste does nothing in invoices
Pasting a screenshot into an invoice does nothing since the new editor.
Ami drafted
Ravi Kasprzak
8:10 AM
Per-client reports
Can you add a report that groups hours by client?
Sent by Ami
Clio Winslow
8:12 AM
Whole team locked out
Nobody on our team of 15 can sign in since 8 this morning. We have a client deadline today.
Needs you
Zora Faulkner
8:05 AM
Invoice PDF cuts off the last line
The last line item is cut off in the PDF of our latest invoice.
Needs you
Elodie Sandoval
8:00 AM
Thank you for the quick answer
Thank you for the quick answer yesterday, it fixed everything.
Sent by Ami
Calla Rowntree
7:57 AM
Edit a time entry
I logged hours on the wrong day, can I edit the entry?
Sent by Ami
Jarek Strand
7:51 AM
Send an invoice to a client
How do I send an invoice to one of my clients?
Sent by Ami
Cedric Yamamoto
7:30 AM
Recurring invoices
Is there a way to set up an invoice that repeats every month?
Sent by Ami
Eero Salazar
7:20 AM
Can't paste images into invoices
Can't paste images into invoices
Ami drafted
Hallie Grimaldi
7:15 AM
You saved my launch
You saved my launch. The invoice fix came exactly when we needed it, thank you!
Sent by Ami
Yara Rowntree
7:03 AM
Download all my invoices
How can I download every invoice from this year?
Sent by Ami
Bastien Fenwick
6:50 AM
Invoice reminders by text message
Could invoices send a reminder by text message as well as email?
Sent by Ami
Emre Dunmore
6:33 AM
Rename a project
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Pablo Kettering
6:19 AM
Change the invoice currency
Can invoices be in euros instead of dollars?
Sent by Ami
Otti Tennant
6:13 AM
Add a tax rate to invoices
Where can I add tax to my invoices?
Sent by Ami
Linnea Ibarra
6:05 AM
Do you integrate with Jira?
Do you integrate with Jira? We track all our work there.
Sent by Ami
Bryn Yardley
5:58 AM
Change my email
How do I change the email address on my account?
Sent by Ami
Camille Duret
Yesterday
Do you offer a nonprofit discount?
We are a small nonprofit and wondered whether there is a discount for organizations like ours.
Needs you
Cosima Grimaldi
Yesterday
Team timesheet approvals
Could a manager approve timesheets before they go on an invoice?
Sent by Ami
Sunniva Abernathy
Yesterday
Timer keeps running after I stop it
I pressed stop on the timer and it kept counting for another hour.
Needs you
Emeka Nwosu
Yesterday
Can you fill in our security questionnaire?
Our procurement team needs a completed security questionnaire before we can renew. Can you fill in the attached form?
Needs you
Show more
Find
conversations, messages, pages
Menu
Rename workspace
Workspace name
Save name
Cancel
```

## Screens: Inbox

### app-error

*screen.* 



Root classes: `pg-shell`.

Built from: App shell.

**"Something went wrong on our side", Refresh, drawn for dec7** (`answer.html#app-error`, 1440×1000)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
inbox: /inbox/all, the first conversation open
inbox-list-phone: /inbox/all, the list alone, with the dock (390 px)
inbox: one pigeonhole's queue, /inbox/billing
inbox-list-phone: one pigeonhole's queue, /inbox/billing (390 px)
inbox: Nell Abara, "I was charged twice this month", what Ami checked and Ami's draft
inbox-conversation-phone: Nell Abara, "I was charged twice this month", what Ami checked and Ami's draft (390 px)
inbox: Nell Abara, "Sent, and the refund is on its way" with Undo (10), nothing sent yet, drawn for dec7
inbox-conversation-phone: Nell Abara, "Sent, and the refund is on its way" with Undo (10), nothing sent yet, drawn for dec7 (390 px)
inbox: Nell Abara, Ami's reply sent from "Ami at Bird Seed", approved by Wren, $58.00 refunded, drawn for dec7
inbox-conversation-phone: Nell Abara, Ami's reply sent from "Ami at Bird Seed", approved by Wren, $58.00 refunded, drawn for dec7 (390 px)
inbox: Nell Abara, "Take it from here", the draft set aside and an empty composer, drawn for dec7
inbox-conversation-phone: Nell Abara, "Take it from here", the draft set aside and an empty composer, drawn for dec7 (390 px)
inbox: Nell Abara, "The reply was not sent", the draft back with Try again, drawn for dec7
inbox-conversation-phone: Nell Abara, "The reply was not sent", the draft back with Try again, drawn for dec7 (390 px)
inbox: Nell Abara, a teammate approved the same draft first, "That can't be done now", drawn for dec7
inbox-conversation-phone: Nell Abara, a teammate approved the same draft first, "That can't be done now", drawn for dec7 (390 px)
inbox: Cedric Quennell, Ami 52% sure, "Needs you", no draft, Move offered, drawn for dec7
inbox-conversation-phone: Cedric Quennell, Ami 52% sure, "Needs you", no draft, Move offered, drawn for dec7 (390 px)
inbox: Nell Abara, the Snooze menu open (Later today, Tomorrow morning, Next Monday), drawn for dec7
context-menu-phone: Nell Abara, the Snooze sheet (Later today, Tomorrow morning, Next Monday), drawn for dec7 (390 px)
inbox: Billing, the Snoozed filter, one row "Snoozed until tomorrow, 9:00 AM", drawn for dec7
inbox-list-phone: Billing, the Snoozed filter, one row "Snoozed until tomorrow, 9:00 AM", drawn for dec7 (390 px)
inbox: Nell Abara, the Move menu open, listing the other pigeonholes, drawn for dec7
context-menu-phone: Nell Abara, the Move sheet, listing the other pigeonholes, drawn for dec7 (390 px)
inbox: Find, "charged" typed, Nell Abara's conversation found, drawn for dec7
inbox: Find, no match, "No matches", drawn for dec7
inbox: Kind words on the Needs you filter, nothing waiting, drawn for dec7
inbox-list-phone: Kind words on the Needs you filter, nothing waiting, drawn for dec7 (390 px)
inbox: Ami paused, Nell Abara's conversation with no draft, the composer still works, drawn for dec7
inbox-conversation-phone: Ami paused, Nell Abara's conversation with no draft, the composer still works, drawn for dec7 (390 px)
inbox: a done conversation, "Marked done" and Reopen, from the Done filter
inbox: a done conversation, "Marked done" and Reopen, from the Done filter (390 px)
page-menu-phone: the Pages sheet (390 px)
bottom-menu-phone: the Menu sheet (390 px)
find-phone: the Find sheet, empty (390 px)
find-phone: "charged" typed, the matches (390 px)
find-phone: no match, "No matches" (390 px)
inbox: Fledgling, 16 conversations left this month (drawn for billing)
inbox: Fledgling, 16 conversations left this month (drawn for billing) (390 px)
inbox: Fledgling, this month's 100 conversations used (drawn for billing)
inbox: the last payment didn't go through (drawn for billing)
inbox: the last payment didn't go through (drawn for billing) (390 px)
inbox: Kwame's view, the team over Fledgling's 2 seats (drawn for billing)
inbox: Kwame's view, the team over Fledgling's 2 seats (drawn for billing) (390 px)
inbox: the Flock trial ends in 3 days without a card, "Add a card", drawn for dec7
inbox-list-phone: the Flock trial ends in 3 days without a card, "Add a card", drawn for dec7 (390 px)
app-not-found: signed in, "That page isn't here" with Back to the inbox, drawn for dec7
app-not-found-phone: signed in, "That page isn't here" with Back to the inbox, drawn for dec7 (390 px)
app-error: "Something went wrong on our side", Refresh, drawn for dec7
app-error-phone: "Something went wrong on our side", Refresh, drawn for dec7 (390 px)
inbox-list-phone: Fledgling, this month's 100 conversations used (390 px, drawn for billing)
Skip to content
pigeon
Inbox
61
Flocks
3
Ami
6 drafts
Connectors
6 of 6
PIGEONHOLES
Edit
Bug
12
Billing
7
How-to
23
Feature request
9
Urgent
2
Needs a human
3
Kind words
5
Shooed
64
+
New pigeonhole
Ami is working
38 answered alone today. 6 drafts wait for you.
Feedback
0
WC
Wren Castellanos
Head of customers
Something went wrong on our side
Refresh to try again. Nothing you did was lost.
Refresh
```

### app-error-phone

*screen.* 



Root classes: `pg-shell`.

Built from: App shell.

**"Something went wrong on our side", Refresh, drawn for dec7 (390 px)** (`answer.html#app-error-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
inbox: /inbox/all, the first conversation open
inbox-list-phone: /inbox/all, the list alone, with the dock (390 px)
inbox: one pigeonhole's queue, /inbox/billing
inbox-list-phone: one pigeonhole's queue, /inbox/billing (390 px)
inbox: Nell Abara, "I was charged twice this month", what Ami checked and Ami's draft
inbox-conversation-phone: Nell Abara, "I was charged twice this month", what Ami checked and Ami's draft (390 px)
inbox: Nell Abara, "Sent, and the refund is on its way" with Undo (10), nothing sent yet, drawn for dec7
inbox-conversation-phone: Nell Abara, "Sent, and the refund is on its way" with Undo (10), nothing sent yet, drawn for dec7 (390 px)
inbox: Nell Abara, Ami's reply sent from "Ami at Bird Seed", approved by Wren, $58.00 refunded, drawn for dec7
inbox-conversation-phone: Nell Abara, Ami's reply sent from "Ami at Bird Seed", approved by Wren, $58.00 refunded, drawn for dec7 (390 px)
inbox: Nell Abara, "Take it from here", the draft set aside and an empty composer, drawn for dec7
inbox-conversation-phone: Nell Abara, "Take it from here", the draft set aside and an empty composer, drawn for dec7 (390 px)
inbox: Nell Abara, "The reply was not sent", the draft back with Try again, drawn for dec7
inbox-conversation-phone: Nell Abara, "The reply was not sent", the draft back with Try again, drawn for dec7 (390 px)
inbox: Nell Abara, a teammate approved the same draft first, "That can't be done now", drawn for dec7
inbox-conversation-phone: Nell Abara, a teammate approved the same draft first, "That can't be done now", drawn for dec7 (390 px)
inbox: Cedric Quennell, Ami 52% sure, "Needs you", no draft, Move offered, drawn for dec7
inbox-conversation-phone: Cedric Quennell, Ami 52% sure, "Needs you", no draft, Move offered, drawn for dec7 (390 px)
inbox: Nell Abara, the Snooze menu open (Later today, Tomorrow morning, Next Monday), drawn for dec7
context-menu-phone: Nell Abara, the Snooze sheet (Later today, Tomorrow morning, Next Monday), drawn for dec7 (390 px)
inbox: Billing, the Snoozed filter, one row "Snoozed until tomorrow, 9:00 AM", drawn for dec7
inbox-list-phone: Billing, the Snoozed filter, one row "Snoozed until tomorrow, 9:00 AM", drawn for dec7 (390 px)
inbox: Nell Abara, the Move menu open, listing the other pigeonholes, drawn for dec7
context-menu-phone: Nell Abara, the Move sheet, listing the other pigeonholes, drawn for dec7 (390 px)
inbox: Find, "charged" typed, Nell Abara's conversation found, drawn for dec7
inbox: Find, no match, "No matches", drawn for dec7
inbox: Kind words on the Needs you filter, nothing waiting, drawn for dec7
inbox-list-phone: Kind words on the Needs you filter, nothing waiting, drawn for dec7 (390 px)
inbox: Ami paused, Nell Abara's conversation with no draft, the composer still works, drawn for dec7
inbox-conversation-phone: Ami paused, Nell Abara's conversation with no draft, the composer still works, drawn for dec7 (390 px)
inbox: a done conversation, "Marked done" and Reopen, from the Done filter
inbox: a done conversation, "Marked done" and Reopen, from the Done filter (390 px)
page-menu-phone: the Pages sheet (390 px)
bottom-menu-phone: the Menu sheet (390 px)
find-phone: the Find sheet, empty (390 px)
find-phone: "charged" typed, the matches (390 px)
find-phone: no match, "No matches" (390 px)
inbox: Fledgling, 16 conversations left this month (drawn for billing)
inbox: Fledgling, 16 conversations left this month (drawn for billing) (390 px)
inbox: Fledgling, this month's 100 conversations used (drawn for billing)
inbox: the last payment didn't go through (drawn for billing)
inbox: the last payment didn't go through (drawn for billing) (390 px)
inbox: Kwame's view, the team over Fledgling's 2 seats (drawn for billing)
inbox: Kwame's view, the team over Fledgling's 2 seats (drawn for billing) (390 px)
inbox: the Flock trial ends in 3 days without a card, "Add a card", drawn for dec7
inbox-list-phone: the Flock trial ends in 3 days without a card, "Add a card", drawn for dec7 (390 px)
app-not-found: signed in, "That page isn't here" with Back to the inbox, drawn for dec7
app-not-found-phone: signed in, "That page isn't here" with Back to the inbox, drawn for dec7 (390 px)
app-error: "Something went wrong on our side", Refresh, drawn for dec7
app-error-phone: "Something went wrong on our side", Refresh, drawn for dec7 (390 px)
inbox-list-phone: Fledgling, this month's 100 conversations used (390 px, drawn for billing)
Skip to content
Pages
Something went wrong on our side
Refresh to try again. Nothing you did was lost.
Refresh
Find
conversations, messages, pages
Menu
```

**"Something went wrong on our side", Refresh, drawn for dec7 (390 px)** (`answer.html#app-error-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
inbox: /inbox/all, the first conversation open
inbox-list-phone: /inbox/all, the list alone, with the dock (390 px)
inbox: one pigeonhole's queue, /inbox/billing
inbox-list-phone: one pigeonhole's queue, /inbox/billing (390 px)
inbox: Nell Abara, "I was charged twice this month", what Ami checked and Ami's draft
inbox-conversation-phone: Nell Abara, "I was charged twice this month", what Ami checked and Ami's draft (390 px)
inbox: Nell Abara, "Sent, and the refund is on its way" with Undo (10), nothing sent yet, drawn for dec7
inbox-conversation-phone: Nell Abara, "Sent, and the refund is on its way" with Undo (10), nothing sent yet, drawn for dec7 (390 px)
inbox: Nell Abara, Ami's reply sent from "Ami at Bird Seed", approved by Wren, $58.00 refunded, drawn for dec7
inbox-conversation-phone: Nell Abara, Ami's reply sent from "Ami at Bird Seed", approved by Wren, $58.00 refunded, drawn for dec7 (390 px)
inbox: Nell Abara, "Take it from here", the draft set aside and an empty composer, drawn for dec7
inbox-conversation-phone: Nell Abara, "Take it from here", the draft set aside and an empty composer, drawn for dec7 (390 px)
inbox: Nell Abara, "The reply was not sent", the draft back with Try again, drawn for dec7
inbox-conversation-phone: Nell Abara, "The reply was not sent", the draft back with Try again, drawn for dec7 (390 px)
inbox: Nell Abara, a teammate approved the same draft first, "That can't be done now", drawn for dec7
inbox-conversation-phone: Nell Abara, a teammate approved the same draft first, "That can't be done now", drawn for dec7 (390 px)
inbox: Cedric Quennell, Ami 52% sure, "Needs you", no draft, Move offered, drawn for dec7
inbox-conversation-phone: Cedric Quennell, Ami 52% sure, "Needs you", no draft, Move offered, drawn for dec7 (390 px)
inbox: Nell Abara, the Snooze menu open (Later today, Tomorrow morning, Next Monday), drawn for dec7
context-menu-phone: Nell Abara, the Snooze sheet (Later today, Tomorrow morning, Next Monday), drawn for dec7 (390 px)
inbox: Billing, the Snoozed filter, one row "Snoozed until tomorrow, 9:00 AM", drawn for dec7
inbox-list-phone: Billing, the Snoozed filter, one row "Snoozed until tomorrow, 9:00 AM", drawn for dec7 (390 px)
inbox: Nell Abara, the Move menu open, listing the other pigeonholes, drawn for dec7
context-menu-phone: Nell Abara, the Move sheet, listing the other pigeonholes, drawn for dec7 (390 px)
inbox: Find, "charged" typed, Nell Abara's conversation found, drawn for dec7
inbox: Find, no match, "No matches", drawn for dec7
inbox: Kind words on the Needs you filter, nothing waiting, drawn for dec7
inbox-list-phone: Kind words on the Needs you filter, nothing waiting, drawn for dec7 (390 px)
inbox: Ami paused, Nell Abara's conversation with no draft, the composer still works, drawn for dec7
inbox-conversation-phone: Ami paused, Nell Abara's conversation with no draft, the composer still works, drawn for dec7 (390 px)
inbox: a done conversation, "Marked done" and Reopen, from the Done filter
inbox: a done conversation, "Marked done" and Reopen, from the Done filter (390 px)
page-menu-phone: the Pages sheet (390 px)
bottom-menu-phone: the Menu sheet (390 px)
find-phone: the Find sheet, empty (390 px)
find-phone: "charged" typed, the matches (390 px)
find-phone: no match, "No matches" (390 px)
inbox: Fledgling, 16 conversations left this month (drawn for billing)
inbox: Fledgling, 16 conversations left this month (drawn for billing) (390 px)
inbox: Fledgling, this month's 100 conversations used (drawn for billing)
inbox: the last payment didn't go through (drawn for billing)
inbox: the last payment didn't go through (drawn for billing) (390 px)
inbox: Kwame's view, the team over Fledgling's 2 seats (drawn for billing)
inbox: Kwame's view, the team over Fledgling's 2 seats (drawn for billing) (390 px)
inbox: the Flock trial ends in 3 days without a card, "Add a card", drawn for dec7
inbox-list-phone: the Flock trial ends in 3 days without a card, "Add a card", drawn for dec7 (390 px)
app-not-found: signed in, "That page isn't here" with Back to the inbox, drawn for dec7
app-not-found-phone: signed in, "That page isn't here" with Back to the inbox, drawn for dec7 (390 px)
app-error: "Something went wrong on our side", Refresh, drawn for dec7
app-error-phone: "Something went wrong on our side", Refresh, drawn for dec7 (390 px)
inbox-list-phone: Fledgling, this month's 100 conversations used (390 px, drawn for billing)
Skip to content
Pages
Something went wrong on our side
Refresh to try again. Nothing you did was lost.
Refresh
Find
conversations, messages, pages
Menu
```

### app-not-found

*screen.* 



Root classes: `pg-shell`.

Built from: App shell.

**signed in, "That page isn't here" with Back to the inbox, drawn for dec7** (`answer.html#app-not-found`, 1440×1000)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
inbox: /inbox/all, the first conversation open
inbox-list-phone: /inbox/all, the list alone, with the dock (390 px)
inbox: one pigeonhole's queue, /inbox/billing
inbox-list-phone: one pigeonhole's queue, /inbox/billing (390 px)
inbox: Nell Abara, "I was charged twice this month", what Ami checked and Ami's draft
inbox-conversation-phone: Nell Abara, "I was charged twice this month", what Ami checked and Ami's draft (390 px)
inbox: Nell Abara, "Sent, and the refund is on its way" with Undo (10), nothing sent yet, drawn for dec7
inbox-conversation-phone: Nell Abara, "Sent, and the refund is on its way" with Undo (10), nothing sent yet, drawn for dec7 (390 px)
inbox: Nell Abara, Ami's reply sent from "Ami at Bird Seed", approved by Wren, $58.00 refunded, drawn for dec7
inbox-conversation-phone: Nell Abara, Ami's reply sent from "Ami at Bird Seed", approved by Wren, $58.00 refunded, drawn for dec7 (390 px)
inbox: Nell Abara, "Take it from here", the draft set aside and an empty composer, drawn for dec7
inbox-conversation-phone: Nell Abara, "Take it from here", the draft set aside and an empty composer, drawn for dec7 (390 px)
inbox: Nell Abara, "The reply was not sent", the draft back with Try again, drawn for dec7
inbox-conversation-phone: Nell Abara, "The reply was not sent", the draft back with Try again, drawn for dec7 (390 px)
inbox: Nell Abara, a teammate approved the same draft first, "That can't be done now", drawn for dec7
inbox-conversation-phone: Nell Abara, a teammate approved the same draft first, "That can't be done now", drawn for dec7 (390 px)
inbox: Cedric Quennell, Ami 52% sure, "Needs you", no draft, Move offered, drawn for dec7
inbox-conversation-phone: Cedric Quennell, Ami 52% sure, "Needs you", no draft, Move offered, drawn for dec7 (390 px)
inbox: Nell Abara, the Snooze menu open (Later today, Tomorrow morning, Next Monday), drawn for dec7
context-menu-phone: Nell Abara, the Snooze sheet (Later today, Tomorrow morning, Next Monday), drawn for dec7 (390 px)
inbox: Billing, the Snoozed filter, one row "Snoozed until tomorrow, 9:00 AM", drawn for dec7
inbox-list-phone: Billing, the Snoozed filter, one row "Snoozed until tomorrow, 9:00 AM", drawn for dec7 (390 px)
inbox: Nell Abara, the Move menu open, listing the other pigeonholes, drawn for dec7
context-menu-phone: Nell Abara, the Move sheet, listing the other pigeonholes, drawn for dec7 (390 px)
inbox: Find, "charged" typed, Nell Abara's conversation found, drawn for dec7
inbox: Find, no match, "No matches", drawn for dec7
inbox: Kind words on the Needs you filter, nothing waiting, drawn for dec7
inbox-list-phone: Kind words on the Needs you filter, nothing waiting, drawn for dec7 (390 px)
inbox: Ami paused, Nell Abara's conversation with no draft, the composer still works, drawn for dec7
inbox-conversation-phone: Ami paused, Nell Abara's conversation with no draft, the composer still works, drawn for dec7 (390 px)
inbox: a done conversation, "Marked done" and Reopen, from the Done filter
inbox: a done conversation, "Marked done" and Reopen, from the Done filter (390 px)
page-menu-phone: the Pages sheet (390 px)
bottom-menu-phone: the Menu sheet (390 px)
find-phone: the Find sheet, empty (390 px)
find-phone: "charged" typed, the matches (390 px)
find-phone: no match, "No matches" (390 px)
inbox: Fledgling, 16 conversations left this month (drawn for billing)
inbox: Fledgling, 16 conversations left this month (drawn for billing) (390 px)
inbox: Fledgling, this month's 100 conversations used (drawn for billing)
inbox: the last payment didn't go through (drawn for billing)
inbox: the last payment didn't go through (drawn for billing) (390 px)
inbox: Kwame's view, the team over Fledgling's 2 seats (drawn for billing)
inbox: Kwame's view, the team over Fledgling's 2 seats (drawn for billing) (390 px)
inbox: the Flock trial ends in 3 days without a card, "Add a card", drawn for dec7
inbox-list-phone: the Flock trial ends in 3 days without a card, "Add a card", drawn for dec7 (390 px)
app-not-found: signed in, "That page isn't here" with Back to the inbox, drawn for dec7
app-not-found-phone: signed in, "That page isn't here" with Back to the inbox, drawn for dec7 (390 px)
app-error: "Something went wrong on our side", Refresh, drawn for dec7
app-error-phone: "Something went wrong on our side", Refresh, drawn for dec7 (390 px)
inbox-list-phone: Fledgling, this month's 100 conversations used (390 px, drawn for billing)
Skip to content
pigeon
Inbox
61
Flocks
3
Ami
6 drafts
Connectors
6 of 6
PIGEONHOLES
Edit
Bug
12
Billing
7
How-to
23
Feature request
9
Urgent
2
Needs a human
3
Kind words
5
Shooed
64
+
New pigeonhole
Ami is working
38 answered alone today. 6 drafts wait for you.
Feedback
0
WC
Wren Castellanos
Head of customers
That page isn't here
The link may be old, or the page was moved.
Back to the inbox
```

### app-not-found-phone

*screen.* 



Root classes: `pg-shell`.

Built from: App shell.

**signed in, "That page isn't here" with Back to the inbox, drawn for dec7 (390 px)** (`answer.html#app-not-found-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
inbox: /inbox/all, the first conversation open
inbox-list-phone: /inbox/all, the list alone, with the dock (390 px)
inbox: one pigeonhole's queue, /inbox/billing
inbox-list-phone: one pigeonhole's queue, /inbox/billing (390 px)
inbox: Nell Abara, "I was charged twice this month", what Ami checked and Ami's draft
inbox-conversation-phone: Nell Abara, "I was charged twice this month", what Ami checked and Ami's draft (390 px)
inbox: Nell Abara, "Sent, and the refund is on its way" with Undo (10), nothing sent yet, drawn for dec7
inbox-conversation-phone: Nell Abara, "Sent, and the refund is on its way" with Undo (10), nothing sent yet, drawn for dec7 (390 px)
inbox: Nell Abara, Ami's reply sent from "Ami at Bird Seed", approved by Wren, $58.00 refunded, drawn for dec7
inbox-conversation-phone: Nell Abara, Ami's reply sent from "Ami at Bird Seed", approved by Wren, $58.00 refunded, drawn for dec7 (390 px)
inbox: Nell Abara, "Take it from here", the draft set aside and an empty composer, drawn for dec7
inbox-conversation-phone: Nell Abara, "Take it from here", the draft set aside and an empty composer, drawn for dec7 (390 px)
inbox: Nell Abara, "The reply was not sent", the draft back with Try again, drawn for dec7
inbox-conversation-phone: Nell Abara, "The reply was not sent", the draft back with Try again, drawn for dec7 (390 px)
inbox: Nell Abara, a teammate approved the same draft first, "That can't be done now", drawn for dec7
inbox-conversation-phone: Nell Abara, a teammate approved the same draft first, "That can't be done now", drawn for dec7 (390 px)
inbox: Cedric Quennell, Ami 52% sure, "Needs you", no draft, Move offered, drawn for dec7
inbox-conversation-phone: Cedric Quennell, Ami 52% sure, "Needs you", no draft, Move offered, drawn for dec7 (390 px)
inbox: Nell Abara, the Snooze menu open (Later today, Tomorrow morning, Next Monday), drawn for dec7
context-menu-phone: Nell Abara, the Snooze sheet (Later today, Tomorrow morning, Next Monday), drawn for dec7 (390 px)
inbox: Billing, the Snoozed filter, one row "Snoozed until tomorrow, 9:00 AM", drawn for dec7
inbox-list-phone: Billing, the Snoozed filter, one row "Snoozed until tomorrow, 9:00 AM", drawn for dec7 (390 px)
inbox: Nell Abara, the Move menu open, listing the other pigeonholes, drawn for dec7
context-menu-phone: Nell Abara, the Move sheet, listing the other pigeonholes, drawn for dec7 (390 px)
inbox: Find, "charged" typed, Nell Abara's conversation found, drawn for dec7
inbox: Find, no match, "No matches", drawn for dec7
inbox: Kind words on the Needs you filter, nothing waiting, drawn for dec7
inbox-list-phone: Kind words on the Needs you filter, nothing waiting, drawn for dec7 (390 px)
inbox: Ami paused, Nell Abara's conversation with no draft, the composer still works, drawn for dec7
inbox-conversation-phone: Ami paused, Nell Abara's conversation with no draft, the composer still works, drawn for dec7 (390 px)
inbox: a done conversation, "Marked done" and Reopen, from the Done filter
inbox: a done conversation, "Marked done" and Reopen, from the Done filter (390 px)
page-menu-phone: the Pages sheet (390 px)
bottom-menu-phone: the Menu sheet (390 px)
find-phone: the Find sheet, empty (390 px)
find-phone: "charged" typed, the matches (390 px)
find-phone: no match, "No matches" (390 px)
inbox: Fledgling, 16 conversations left this month (drawn for billing)
inbox: Fledgling, 16 conversations left this month (drawn for billing) (390 px)
inbox: Fledgling, this month's 100 conversations used (drawn for billing)
inbox: the last payment didn't go through (drawn for billing)
inbox: the last payment didn't go through (drawn for billing) (390 px)
inbox: Kwame's view, the team over Fledgling's 2 seats (drawn for billing)
inbox: Kwame's view, the team over Fledgling's 2 seats (drawn for billing) (390 px)
inbox: the Flock trial ends in 3 days without a card, "Add a card", drawn for dec7
inbox-list-phone: the Flock trial ends in 3 days without a card, "Add a card", drawn for dec7 (390 px)
app-not-found: signed in, "That page isn't here" with Back to the inbox, drawn for dec7
app-not-found-phone: signed in, "That page isn't here" with Back to the inbox, drawn for dec7 (390 px)
app-error: "Something went wrong on our side", Refresh, drawn for dec7
app-error-phone: "Something went wrong on our side", Refresh, drawn for dec7 (390 px)
inbox-list-phone: Fledgling, this month's 100 conversations used (390 px, drawn for billing)
Skip to content
Pages
That page isn't here
The link may be old, or the page was moved.
Back to the inbox
Find
conversations, messages, pages
Menu
```

**signed in, "That page isn't here" with Back to the inbox, drawn for dec7 (390 px)** (`answer.html#app-not-found-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
inbox: /inbox/all, the first conversation open
inbox-list-phone: /inbox/all, the list alone, with the dock (390 px)
inbox: one pigeonhole's queue, /inbox/billing
inbox-list-phone: one pigeonhole's queue, /inbox/billing (390 px)
inbox: Nell Abara, "I was charged twice this month", what Ami checked and Ami's draft
inbox-conversation-phone: Nell Abara, "I was charged twice this month", what Ami checked and Ami's draft (390 px)
inbox: Nell Abara, "Sent, and the refund is on its way" with Undo (10), nothing sent yet, drawn for dec7
inbox-conversation-phone: Nell Abara, "Sent, and the refund is on its way" with Undo (10), nothing sent yet, drawn for dec7 (390 px)
inbox: Nell Abara, Ami's reply sent from "Ami at Bird Seed", approved by Wren, $58.00 refunded, drawn for dec7
inbox-conversation-phone: Nell Abara, Ami's reply sent from "Ami at Bird Seed", approved by Wren, $58.00 refunded, drawn for dec7 (390 px)
inbox: Nell Abara, "Take it from here", the draft set aside and an empty composer, drawn for dec7
inbox-conversation-phone: Nell Abara, "Take it from here", the draft set aside and an empty composer, drawn for dec7 (390 px)
inbox: Nell Abara, "The reply was not sent", the draft back with Try again, drawn for dec7
inbox-conversation-phone: Nell Abara, "The reply was not sent", the draft back with Try again, drawn for dec7 (390 px)
inbox: Nell Abara, a teammate approved the same draft first, "That can't be done now", drawn for dec7
inbox-conversation-phone: Nell Abara, a teammate approved the same draft first, "That can't be done now", drawn for dec7 (390 px)
inbox: Cedric Quennell, Ami 52% sure, "Needs you", no draft, Move offered, drawn for dec7
inbox-conversation-phone: Cedric Quennell, Ami 52% sure, "Needs you", no draft, Move offered, drawn for dec7 (390 px)
inbox: Nell Abara, the Snooze menu open (Later today, Tomorrow morning, Next Monday), drawn for dec7
context-menu-phone: Nell Abara, the Snooze sheet (Later today, Tomorrow morning, Next Monday), drawn for dec7 (390 px)
inbox: Billing, the Snoozed filter, one row "Snoozed until tomorrow, 9:00 AM", drawn for dec7
inbox-list-phone: Billing, the Snoozed filter, one row "Snoozed until tomorrow, 9:00 AM", drawn for dec7 (390 px)
inbox: Nell Abara, the Move menu open, listing the other pigeonholes, drawn for dec7
context-menu-phone: Nell Abara, the Move sheet, listing the other pigeonholes, drawn for dec7 (390 px)
inbox: Find, "charged" typed, Nell Abara's conversation found, drawn for dec7
inbox: Find, no match, "No matches", drawn for dec7
inbox: Kind words on the Needs you filter, nothing waiting, drawn for dec7
inbox-list-phone: Kind words on the Needs you filter, nothing waiting, drawn for dec7 (390 px)
inbox: Ami paused, Nell Abara's conversation with no draft, the composer still works, drawn for dec7
inbox-conversation-phone: Ami paused, Nell Abara's conversation with no draft, the composer still works, drawn for dec7 (390 px)
inbox: a done conversation, "Marked done" and Reopen, from the Done filter
inbox: a done conversation, "Marked done" and Reopen, from the Done filter (390 px)
page-menu-phone: the Pages sheet (390 px)
bottom-menu-phone: the Menu sheet (390 px)
find-phone: the Find sheet, empty (390 px)
find-phone: "charged" typed, the matches (390 px)
find-phone: no match, "No matches" (390 px)
inbox: Fledgling, 16 conversations left this month (drawn for billing)
inbox: Fledgling, 16 conversations left this month (drawn for billing) (390 px)
inbox: Fledgling, this month's 100 conversations used (drawn for billing)
inbox: the last payment didn't go through (drawn for billing)
inbox: the last payment didn't go through (drawn for billing) (390 px)
inbox: Kwame's view, the team over Fledgling's 2 seats (drawn for billing)
inbox: Kwame's view, the team over Fledgling's 2 seats (drawn for billing) (390 px)
inbox: the Flock trial ends in 3 days without a card, "Add a card", drawn for dec7
inbox-list-phone: the Flock trial ends in 3 days without a card, "Add a card", drawn for dec7 (390 px)
app-not-found: signed in, "That page isn't here" with Back to the inbox, drawn for dec7
app-not-found-phone: signed in, "That page isn't here" with Back to the inbox, drawn for dec7 (390 px)
app-error: "Something went wrong on our side", Refresh, drawn for dec7
app-error-phone: "Something went wrong on our side", Refresh, drawn for dec7 (390 px)
inbox-list-phone: Fledgling, this month's 100 conversations used (390 px, drawn for billing)
Skip to content
Pages
That page isn't here
The link may be old, or the page was moved.
Back to the inbox
Find
conversations, messages, pages
Menu
```

### bottom-menu-phone

*screen.* 



Root classes: `pg-shell`.

Built from: App shell.

**the Menu sheet (390 px)** (`answer.html#bottom-menu-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
inbox: /inbox/all, the first conversation open
inbox-list-phone: /inbox/all, the list alone, with the dock (390 px)
inbox: one pigeonhole's queue, /inbox/billing
inbox-list-phone: one pigeonhole's queue, /inbox/billing (390 px)
inbox: Nell Abara, "I was charged twice this month", what Ami checked and Ami's draft
inbox-conversation-phone: Nell Abara, "I was charged twice this month", what Ami checked and Ami's draft (390 px)
inbox: Nell Abara, "Sent, and the refund is on its way" with Undo (10), nothing sent yet, drawn for dec7
inbox-conversation-phone: Nell Abara, "Sent, and the refund is on its way" with Undo (10), nothing sent yet, drawn for dec7 (390 px)
inbox: Nell Abara, Ami's reply sent from "Ami at Bird Seed", approved by Wren, $58.00 refunded, drawn for dec7
inbox-conversation-phone: Nell Abara, Ami's reply sent from "Ami at Bird Seed", approved by Wren, $58.00 refunded, drawn for dec7 (390 px)
inbox: Nell Abara, "Take it from here", the draft set aside and an empty composer, drawn for dec7
inbox-conversation-phone: Nell Abara, "Take it from here", the draft set aside and an empty composer, drawn for dec7 (390 px)
inbox: Nell Abara, "The reply was not sent", the draft back with Try again, drawn for dec7
inbox-conversation-phone: Nell Abara, "The reply was not sent", the draft back with Try again, drawn for dec7 (390 px)
inbox: Nell Abara, a teammate approved the same draft first, "That can't be done now", drawn for dec7
inbox-conversation-phone: Nell Abara, a teammate approved the same draft first, "That can't be done now", drawn for dec7 (390 px)
inbox: Cedric Quennell, Ami 52% sure, "Needs you", no draft, Move offered, drawn for dec7
inbox-conversation-phone: Cedric Quennell, Ami 52% sure, "Needs you", no draft, Move offered, drawn for dec7 (390 px)
inbox: Nell Abara, the Snooze menu open (Later today, Tomorrow morning, Next Monday), drawn for dec7
context-menu-phone: Nell Abara, the Snooze sheet (Later today, Tomorrow morning, Next Monday), drawn for dec7 (390 px)
inbox: Billing, the Snoozed filter, one row "Snoozed until tomorrow, 9:00 AM", drawn for dec7
inbox-list-phone: Billing, the Snoozed filter, one row "Snoozed until tomorrow, 9:00 AM", drawn for dec7 (390 px)
inbox: Nell Abara, the Move menu open, listing the other pigeonholes, drawn for dec7
context-menu-phone: Nell Abara, the Move sheet, listing the other pigeonholes, drawn for dec7 (390 px)
inbox: Find, "charged" typed, Nell Abara's conversation found, drawn for dec7
inbox: Find, no match, "No matches", drawn for dec7
inbox: Kind words on the Needs you filter, nothing waiting, drawn for dec7
inbox-list-phone: Kind words on the Needs you filter, nothing waiting, drawn for dec7 (390 px)
inbox: Ami paused, Nell Abara's conversation with no draft, the composer still works, drawn for dec7
inbox-conversation-phone: Ami paused, Nell Abara's conversation with no draft, the composer still works, drawn for dec7 (390 px)
inbox: a done conversation, "Marked done" and Reopen, from the Done filter
inbox: a done conversation, "Marked done" and Reopen, from the Done filter (390 px)
page-menu-phone: the Pages sheet (390 px)
bottom-menu-phone: the Menu sheet (390 px)
find-phone: the Find sheet, empty (390 px)
find-phone: "charged" typed, the matches (390 px)
find-phone: no match, "No matches" (390 px)
inbox: Fledgling, 16 conversations left this month (drawn for billing)
inbox: Fledgling, 16 conversations left this month (drawn for billing) (390 px)
inbox: Fledgling, this month's 100 conversations used (drawn for billing)
inbox: the last payment didn't go through (drawn for billing)
inbox: the last payment didn't go through (drawn for billing) (390 px)
inbox: Kwame's view, the team over Fledgling's 2 seats (drawn for billing)
inbox: Kwame's view, the team over Fledgling's 2 seats (drawn for billing) (390 px)
inbox: the Flock trial ends in 3 days without a card, "Add a card", drawn for dec7
inbox-list-phone: the Flock trial ends in 3 days without a card, "Add a card", drawn for dec7 (390 px)
app-not-found: signed in, "That page isn't here" with Back to the inbox, drawn for dec7
app-not-found-phone: signed in, "That page isn't here" with Back to the inbox, drawn for dec7 (390 px)
app-error: "Something went wrong on our side", Refresh, drawn for dec7
app-error-phone: "Something went wrong on our side", Refresh, drawn for dec7 (390 px)
inbox-list-phone: Fledgling, this month's 100 conversations used (390 px, drawn for billing)
Skip to content
Pages
Inbox
61 open
All
Needs you
Ami handled
Snoozed
Done
Oskar Oyelowo
10:36 AM
How do I invite a teammate?
Hi, how do I invite a teammate to our workspace?
Sent by Ami
Nell Abara
10:31 AM
I was charged twice this month
Hi, I just looked at our card statement and Bird Seed charged us twice on November 3rd. Same amount both times. Can you
Ami drafted
Cedric Quennell
10:20 AM
Different rates for weekends
We bill weekend work at a higher rate. Could the rate depend on the day?
Needs you
Bastien Gentile
10:16 AM
Remove a client
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Naomi Quiroga
10:14 AM
Add a second admin
Can another person manage billing for us?
Sent by Ami
Edda Bellweather
10:10 AM
Thanks to the whole team
Thanks to the whole team for the new invoice layout, our clients love it.
Sent by Ami
Viktor Elmgren
10:05 AM
Changing our renewal terms
Hi, our renewal is coming up on December 1st. Before we sign again we'd like to talk about a two-year term, and whether
Needs you
Ines Grimaldi
10:05 AM
Link time entries to calendar events
Can time entries be created from my calendar events?
Needs you
Chidi Kovalenko
10:02 AM
Reset my password
I forgot my password, how do I reset it?
Sent by Ami
Anders Koll
10:02 AM
Need an invoice with our VAT number
Could you add our VAT ID to the October invoice? We need it for our accountant, and the one we received does not show
Ami drafted
Hana Morikawa
9:47 AM
Switching from monthly to annual
We would like to move to annual billing. Can you tell us what the prorated amount would be for this month?
Needs you
Ines Okafor
9:40 AM
A budget alert on projects
I'd love an alert when a project reaches 80 percent of its budget.
Sent by Ami
Lior Sefton
9:40 AM
Logo paste ignored by the new editor
Cannot paste a logo into an invoice note, the new editor ignores it.
Ami drafted
Asha Ibarra
9:36 AM
Pause the timer
Is there a pause button on the timer?
Sent by Ami
Selma Valdez
9:31 AM
Track time from my phone
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Chidi Nakagawa
9:33 AM
Timesheets vanished after the sync
All of last week's timesheets are gone after the overnight sync. This is urgent, we invoice today.
Needs you
Fabio Strand
9:30 AM
Share a report with a client
How do I share a report with a client?
Sent by Ami
Naomi Rowntree
9:28 AM
Where are my exports?
I pressed Export but I cannot find the file. Where do my exports go?
Sent by Ami
Paola Benedetti
9:22 AM
Second time asking about data deletion
This is the second time I am asking about deleting our data, and nobody has answered me yet. Please write back today.
Needs you
Luz Yardley
9:20 AM
Great support
Just wanted to say your support has been wonderful.
Sent by Ami
Yusuf Rahal
9:15 AM
Receipt went to the wrong email
Our receipts still go to someone who left the company. Can you send them to our finance address instead?
Sent by Ami
Zane Yamamoto
9:05 AM
Image paste broken in the new editor
Image paste is broken in the new invoice editor.
Ami drafted
Alba Thackeray
8:55 AM
Zapier connection
Do you have a Zapier connection?
Sent by Ami
Ilse Okafor
8:52 AM
Merge two projects
We made two projects for the same client, can they be merged?
Sent by Ami
Anselm Radcliffe
8:48 AM
Set an hourly rate per project
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Saoirse Okafor
8:48 AM
Set a weekly hours reminder
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Vera Gentile
8:46 AM
Import entries from a spreadsheet
Can I import time entries from a spreadsheet?
Sent by Ami
Agnes Okonkwo
8:40 AM
Best timesheets I've used
This is the best timesheet tool I've used in ten years of freelancing.
Sent by Ami
Abel Tennant
8:35 AM
Archive a finished project
How do I archive a project that is finished?
Sent by Ami
Perrin Novak
8:15 AM
Screenshot paste does nothing in invoices
Pasting a screenshot into an invoice does nothing since the new editor.
Ami drafted
Ravi Kasprzak
8:10 AM
Per-client reports
Can you add a report that groups hours by client?
Sent by Ami
Clio Winslow
8:12 AM
Whole team locked out
Nobody on our team of 15 can sign in since 8 this morning. We have a client deadline today.
Needs you
Zora Faulkner
8:05 AM
Invoice PDF cuts off the last line
The last line item is cut off in the PDF of our latest invoice.
Needs you
Elodie Sandoval
8:00 AM
Thank you for the quick answer
Thank you for the quick answer yesterday, it fixed everything.
Sent by Ami
Calla Rowntree
7:57 AM
Edit a time entry
I logged hours on the wrong day, can I edit the entry?
Sent by Ami
Jarek Strand
7:51 AM
Send an invoice to a client
How do I send an invoice to one of my clients?
Sent by Ami
Cedric Yamamoto
7:30 AM
Recurring invoices
Is there a way to set up an invoice that repeats every month?
Sent by Ami
Eero Salazar
7:20 AM
Can't paste images into invoices
Can't paste images into invoices
Ami drafted
Hallie Grimaldi
7:15 AM
You saved my launch
You saved my launch. The invoice fix came exactly when we needed it, thank you!
Sent by Ami
Yara Rowntree
7:03 AM
Download all my invoices
How can I download every invoice from this year?
Sent by Ami
Bastien Fenwick
6:50 AM
Invoice reminders by text message
Could invoices send a reminder by text message as well as email?
Sent by Ami
Emre Dunmore
6:33 AM
Rename a project
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Pablo Kettering
6:19 AM
Change the invoice currency
Can invoices be in euros instead of dollars?
Sent by Ami
Otti Tennant
6:13 AM
Add a tax rate to invoices
Where can I add tax to my invoices?
Sent by Ami
Linnea Ibarra
6:05 AM
Do you integrate with Jira?
Do you integrate with Jira? We track all our work there.
Sent by Ami
Bryn Yardley
5:58 AM
Change my email
How do I change the email address on my account?
Sent by Ami
Camille Duret
Yesterday
Do you offer a nonprofit discount?
We are a small nonprofit and wondered whether there is a discount for organizations like ours.
Needs you
Cosima Grimaldi
Yesterday
Team timesheet approvals
Could a manager approve timesheets before they go on an invoice?
Sent by Ami
Sunniva Abernathy
Yesterday
Timer keeps running after I stop it
I pressed stop on the timer and it kept counting for another hour.
Needs you
Emeka Nwosu
Yesterday
Can you fill in our security questionnaire?
Our procurement team needs a completed security questionnaire before we can renew. Can you fill in the attached form?
Needs you
Show more
Find
conversations, messages, pages
Menu
Menu
WORKSPACE
Feedback
0
Team
Billing
Replay setup
ACCOUNT
WC
Wren Castellanos
Head of customers
Bird Seed
Rename workspace
Sign out
```

**the Menu sheet (390 px)** (`answer.html#bottom-menu-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
inbox: /inbox/all, the first conversation open
inbox-list-phone: /inbox/all, the list alone, with the dock (390 px)
inbox: one pigeonhole's queue, /inbox/billing
inbox-list-phone: one pigeonhole's queue, /inbox/billing (390 px)
inbox: Nell Abara, "I was charged twice this month", what Ami checked and Ami's draft
inbox-conversation-phone: Nell Abara, "I was charged twice this month", what Ami checked and Ami's draft (390 px)
inbox: Nell Abara, "Sent, and the refund is on its way" with Undo (10), nothing sent yet, drawn for dec7
inbox-conversation-phone: Nell Abara, "Sent, and the refund is on its way" with Undo (10), nothing sent yet, drawn for dec7 (390 px)
inbox: Nell Abara, Ami's reply sent from "Ami at Bird Seed", approved by Wren, $58.00 refunded, drawn for dec7
inbox-conversation-phone: Nell Abara, Ami's reply sent from "Ami at Bird Seed", approved by Wren, $58.00 refunded, drawn for dec7 (390 px)
inbox: Nell Abara, "Take it from here", the draft set aside and an empty composer, drawn for dec7
inbox-conversation-phone: Nell Abara, "Take it from here", the draft set aside and an empty composer, drawn for dec7 (390 px)
inbox: Nell Abara, "The reply was not sent", the draft back with Try again, drawn for dec7
inbox-conversation-phone: Nell Abara, "The reply was not sent", the draft back with Try again, drawn for dec7 (390 px)
inbox: Nell Abara, a teammate approved the same draft first, "That can't be done now", drawn for dec7
inbox-conversation-phone: Nell Abara, a teammate approved the same draft first, "That can't be done now", drawn for dec7 (390 px)
inbox: Cedric Quennell, Ami 52% sure, "Needs you", no draft, Move offered, drawn for dec7
inbox-conversation-phone: Cedric Quennell, Ami 52% sure, "Needs you", no draft, Move offered, drawn for dec7 (390 px)
inbox: Nell Abara, the Snooze menu open (Later today, Tomorrow morning, Next Monday), drawn for dec7
context-menu-phone: Nell Abara, the Snooze sheet (Later today, Tomorrow morning, Next Monday), drawn for dec7 (390 px)
inbox: Billing, the Snoozed filter, one row "Snoozed until tomorrow, 9:00 AM", drawn for dec7
inbox-list-phone: Billing, the Snoozed filter, one row "Snoozed until tomorrow, 9:00 AM", drawn for dec7 (390 px)
inbox: Nell Abara, the Move menu open, listing the other pigeonholes, drawn for dec7
context-menu-phone: Nell Abara, the Move sheet, listing the other pigeonholes, drawn for dec7 (390 px)
inbox: Find, "charged" typed, Nell Abara's conversation found, drawn for dec7
inbox: Find, no match, "No matches", drawn for dec7
inbox: Kind words on the Needs you filter, nothing waiting, drawn for dec7
inbox-list-phone: Kind words on the Needs you filter, nothing waiting, drawn for dec7 (390 px)
inbox: Ami paused, Nell Abara's conversation with no draft, the composer still works, drawn for dec7
inbox-conversation-phone: Ami paused, Nell Abara's conversation with no draft, the composer still works, drawn for dec7 (390 px)
inbox: a done conversation, "Marked done" and Reopen, from the Done filter
inbox: a done conversation, "Marked done" and Reopen, from the Done filter (390 px)
page-menu-phone: the Pages sheet (390 px)
bottom-menu-phone: the Menu sheet (390 px)
find-phone: the Find sheet, empty (390 px)
find-phone: "charged" typed, the matches (390 px)
find-phone: no match, "No matches" (390 px)
inbox: Fledgling, 16 conversations left this month (drawn for billing)
inbox: Fledgling, 16 conversations left this month (drawn for billing) (390 px)
inbox: Fledgling, this month's 100 conversations used (drawn for billing)
inbox: the last payment didn't go through (drawn for billing)
inbox: the last payment didn't go through (drawn for billing) (390 px)
inbox: Kwame's view, the team over Fledgling's 2 seats (drawn for billing)
inbox: Kwame's view, the team over Fledgling's 2 seats (drawn for billing) (390 px)
inbox: the Flock trial ends in 3 days without a card, "Add a card", drawn for dec7
inbox-list-phone: the Flock trial ends in 3 days without a card, "Add a card", drawn for dec7 (390 px)
app-not-found: signed in, "That page isn't here" with Back to the inbox, drawn for dec7
app-not-found-phone: signed in, "That page isn't here" with Back to the inbox, drawn for dec7 (390 px)
app-error: "Something went wrong on our side", Refresh, drawn for dec7
app-error-phone: "Something went wrong on our side", Refresh, drawn for dec7 (390 px)
inbox-list-phone: Fledgling, this month's 100 conversations used (390 px, drawn for billing)
Skip to content
Pages
Inbox
61 open
All
Needs you
Ami handled
Snoozed
Done
Oskar Oyelowo
10:36 AM
How do I invite a teammate?
Hi, how do I invite a teammate to our workspace?
Sent by Ami
Nell Abara
10:31 AM
I was charged twice this month
Hi, I just looked at our card statement and Bird Seed charged us twice on November 3rd. Same amount both times. Can you
Ami drafted
Cedric Quennell
10:20 AM
Different rates for weekends
We bill weekend work at a higher rate. Could the rate depend on the day?
Needs you
Bastien Gentile
10:16 AM
Remove a client
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Naomi Quiroga
10:14 AM
Add a second admin
Can another person manage billing for us?
Sent by Ami
Edda Bellweather
10:10 AM
Thanks to the whole team
Thanks to the whole team for the new invoice layout, our clients love it.
Sent by Ami
Viktor Elmgren
10:05 AM
Changing our renewal terms
Hi, our renewal is coming up on December 1st. Before we sign again we'd like to talk about a two-year term, and whether
Needs you
Ines Grimaldi
10:05 AM
Link time entries to calendar events
Can time entries be created from my calendar events?
Needs you
Chidi Kovalenko
10:02 AM
Reset my password
I forgot my password, how do I reset it?
Sent by Ami
Anders Koll
10:02 AM
Need an invoice with our VAT number
Could you add our VAT ID to the October invoice? We need it for our accountant, and the one we received does not show
Ami drafted
Hana Morikawa
9:47 AM
Switching from monthly to annual
We would like to move to annual billing. Can you tell us what the prorated amount would be for this month?
Needs you
Ines Okafor
9:40 AM
A budget alert on projects
I'd love an alert when a project reaches 80 percent of its budget.
Sent by Ami
Lior Sefton
9:40 AM
Logo paste ignored by the new editor
Cannot paste a logo into an invoice note, the new editor ignores it.
Ami drafted
Asha Ibarra
9:36 AM
Pause the timer
Is there a pause button on the timer?
Sent by Ami
Selma Valdez
9:31 AM
Track time from my phone
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Chidi Nakagawa
9:33 AM
Timesheets vanished after the sync
All of last week's timesheets are gone after the overnight sync. This is urgent, we invoice today.
Needs you
Fabio Strand
9:30 AM
Share a report with a client
How do I share a report with a client?
Sent by Ami
Naomi Rowntree
9:28 AM
Where are my exports?
I pressed Export but I cannot find the file. Where do my exports go?
Sent by Ami
Paola Benedetti
9:22 AM
Second time asking about data deletion
This is the second time I am asking about deleting our data, and nobody has answered me yet. Please write back today.
Needs you
Luz Yardley
9:20 AM
Great support
Just wanted to say your support has been wonderful.
Sent by Ami
Yusuf Rahal
9:15 AM
Receipt went to the wrong email
Our receipts still go to someone who left the company. Can you send them to our finance address instead?
Sent by Ami
Zane Yamamoto
9:05 AM
Image paste broken in the new editor
Image paste is broken in the new invoice editor.
Ami drafted
Alba Thackeray
8:55 AM
Zapier connection
Do you have a Zapier connection?
Sent by Ami
Ilse Okafor
8:52 AM
Merge two projects
We made two projects for the same client, can they be merged?
Sent by Ami
Anselm Radcliffe
8:48 AM
Set an hourly rate per project
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Saoirse Okafor
8:48 AM
Set a weekly hours reminder
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Vera Gentile
8:46 AM
Import entries from a spreadsheet
Can I import time entries from a spreadsheet?
Sent by Ami
Agnes Okonkwo
8:40 AM
Best timesheets I've used
This is the best timesheet tool I've used in ten years of freelancing.
Sent by Ami
Abel Tennant
8:35 AM
Archive a finished project
How do I archive a project that is finished?
Sent by Ami
Perrin Novak
8:15 AM
Screenshot paste does nothing in invoices
Pasting a screenshot into an invoice does nothing since the new editor.
Ami drafted
Ravi Kasprzak
8:10 AM
Per-client reports
Can you add a report that groups hours by client?
Sent by Ami
Clio Winslow
8:12 AM
Whole team locked out
Nobody on our team of 15 can sign in since 8 this morning. We have a client deadline today.
Needs you
Zora Faulkner
8:05 AM
Invoice PDF cuts off the last line
The last line item is cut off in the PDF of our latest invoice.
Needs you
Elodie Sandoval
8:00 AM
Thank you for the quick answer
Thank you for the quick answer yesterday, it fixed everything.
Sent by Ami
Calla Rowntree
7:57 AM
Edit a time entry
I logged hours on the wrong day, can I edit the entry?
Sent by Ami
Jarek Strand
7:51 AM
Send an invoice to a client
How do I send an invoice to one of my clients?
Sent by Ami
Cedric Yamamoto
7:30 AM
Recurring invoices
Is there a way to set up an invoice that repeats every month?
Sent by Ami
Eero Salazar
7:20 AM
Can't paste images into invoices
Can't paste images into invoices
Ami drafted
Hallie Grimaldi
7:15 AM
You saved my launch
You saved my launch. The invoice fix came exactly when we needed it, thank you!
Sent by Ami
Yara Rowntree
7:03 AM
Download all my invoices
How can I download every invoice from this year?
Sent by Ami
Bastien Fenwick
6:50 AM
Invoice reminders by text message
Could invoices send a reminder by text message as well as email?
Sent by Ami
Emre Dunmore
6:33 AM
Rename a project
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Pablo Kettering
6:19 AM
Change the invoice currency
Can invoices be in euros instead of dollars?
Sent by Ami
Otti Tennant
6:13 AM
Add a tax rate to invoices
Where can I add tax to my invoices?
Sent by Ami
Linnea Ibarra
6:05 AM
Do you integrate with Jira?
Do you integrate with Jira? We track all our work there.
Sent by Ami
Bryn Yardley
5:58 AM
Change my email
How do I change the email address on my account?
Sent by Ami
Camille Duret
Yesterday
Do you offer a nonprofit discount?
We are a small nonprofit and wondered whether there is a discount for organizations like ours.
Needs you
Cosima Grimaldi
Yesterday
Team timesheet approvals
Could a manager approve timesheets before they go on an invoice?
Sent by Ami
Sunniva Abernathy
Yesterday
Timer keeps running after I stop it
I pressed stop on the timer and it kept counting for another hour.
Needs you
Emeka Nwosu
Yesterday
Can you fill in our security questionnaire?
Our procurement team needs a completed security questionnaire before we can renew. Can you fill in the attached form?
Needs you
Show more
Find
conversations, messages, pages
Menu
Menu
WORKSPACE
Feedback
0
Team
Billing
Replay setup
ACCOUNT
WC
Wren Castellanos
Head of customers
Bird Seed
Rename workspace
Sign out
```

### find-phone

*screen.* 



Root classes: `pg-shell`.

Built from: App shell.

**the Find sheet, empty (390 px)** (`answer.html#find-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
inbox: /inbox/all, the first conversation open
inbox-list-phone: /inbox/all, the list alone, with the dock (390 px)
inbox: one pigeonhole's queue, /inbox/billing
inbox-list-phone: one pigeonhole's queue, /inbox/billing (390 px)
inbox: Nell Abara, "I was charged twice this month", what Ami checked and Ami's draft
inbox-conversation-phone: Nell Abara, "I was charged twice this month", what Ami checked and Ami's draft (390 px)
inbox: Nell Abara, "Sent, and the refund is on its way" with Undo (10), nothing sent yet, drawn for dec7
inbox-conversation-phone: Nell Abara, "Sent, and the refund is on its way" with Undo (10), nothing sent yet, drawn for dec7 (390 px)
inbox: Nell Abara, Ami's reply sent from "Ami at Bird Seed", approved by Wren, $58.00 refunded, drawn for dec7
inbox-conversation-phone: Nell Abara, Ami's reply sent from "Ami at Bird Seed", approved by Wren, $58.00 refunded, drawn for dec7 (390 px)
inbox: Nell Abara, "Take it from here", the draft set aside and an empty composer, drawn for dec7
inbox-conversation-phone: Nell Abara, "Take it from here", the draft set aside and an empty composer, drawn for dec7 (390 px)
inbox: Nell Abara, "The reply was not sent", the draft back with Try again, drawn for dec7
inbox-conversation-phone: Nell Abara, "The reply was not sent", the draft back with Try again, drawn for dec7 (390 px)
inbox: Nell Abara, a teammate approved the same draft first, "That can't be done now", drawn for dec7
inbox-conversation-phone: Nell Abara, a teammate approved the same draft first, "That can't be done now", drawn for dec7 (390 px)
inbox: Cedric Quennell, Ami 52% sure, "Needs you", no draft, Move offered, drawn for dec7
inbox-conversation-phone: Cedric Quennell, Ami 52% sure, "Needs you", no draft, Move offered, drawn for dec7 (390 px)
inbox: Nell Abara, the Snooze menu open (Later today, Tomorrow morning, Next Monday), drawn for dec7
context-menu-phone: Nell Abara, the Snooze sheet (Later today, Tomorrow morning, Next Monday), drawn for dec7 (390 px)
inbox: Billing, the Snoozed filter, one row "Snoozed until tomorrow, 9:00 AM", drawn for dec7
inbox-list-phone: Billing, the Snoozed filter, one row "Snoozed until tomorrow, 9:00 AM", drawn for dec7 (390 px)
inbox: Nell Abara, the Move menu open, listing the other pigeonholes, drawn for dec7
context-menu-phone: Nell Abara, the Move sheet, listing the other pigeonholes, drawn for dec7 (390 px)
inbox: Find, "charged" typed, Nell Abara's conversation found, drawn for dec7
inbox: Find, no match, "No matches", drawn for dec7
inbox: Kind words on the Needs you filter, nothing waiting, drawn for dec7
inbox-list-phone: Kind words on the Needs you filter, nothing waiting, drawn for dec7 (390 px)
inbox: Ami paused, Nell Abara's conversation with no draft, the composer still works, drawn for dec7
inbox-conversation-phone: Ami paused, Nell Abara's conversation with no draft, the composer still works, drawn for dec7 (390 px)
inbox: a done conversation, "Marked done" and Reopen, from the Done filter
inbox: a done conversation, "Marked done" and Reopen, from the Done filter (390 px)
page-menu-phone: the Pages sheet (390 px)
bottom-menu-phone: the Menu sheet (390 px)
find-phone: the Find sheet, empty (390 px)
find-phone: "charged" typed, the matches (390 px)
find-phone: no match, "No matches" (390 px)
inbox: Fledgling, 16 conversations left this month (drawn for billing)
inbox: Fledgling, 16 conversations left this month (drawn for billing) (390 px)
inbox: Fledgling, this month's 100 conversations used (drawn for billing)
inbox: the last payment didn't go through (drawn for billing)
inbox: the last payment didn't go through (drawn for billing) (390 px)
inbox: Kwame's view, the team over Fledgling's 2 seats (drawn for billing)
inbox: Kwame's view, the team over Fledgling's 2 seats (drawn for billing) (390 px)
inbox: the Flock trial ends in 3 days without a card, "Add a card", drawn for dec7
inbox-list-phone: the Flock trial ends in 3 days without a card, "Add a card", drawn for dec7 (390 px)
app-not-found: signed in, "That page isn't here" with Back to the inbox, drawn for dec7
app-not-found-phone: signed in, "That page isn't here" with Back to the inbox, drawn for dec7 (390 px)
app-error: "Something went wrong on our side", Refresh, drawn for dec7
app-error-phone: "Something went wrong on our side", Refresh, drawn for dec7 (390 px)
inbox-list-phone: Fledgling, this month's 100 conversations used (390 px, drawn for billing)
Skip to content
Pages
Inbox
61 open
All
Needs you
Ami handled
Snoozed
Done
Oskar Oyelowo
10:36 AM
How do I invite a teammate?
Hi, how do I invite a teammate to our workspace?
Sent by Ami
Nell Abara
10:31 AM
I was charged twice this month
Hi, I just looked at our card statement and Bird Seed charged us twice on November 3rd. Same amount both times. Can you
Ami drafted
Cedric Quennell
10:20 AM
Different rates for weekends
We bill weekend work at a higher rate. Could the rate depend on the day?
Needs you
Bastien Gentile
10:16 AM
Remove a client
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Naomi Quiroga
10:14 AM
Add a second admin
Can another person manage billing for us?
Sent by Ami
Edda Bellweather
10:10 AM
Thanks to the whole team
Thanks to the whole team for the new invoice layout, our clients love it.
Sent by Ami
Viktor Elmgren
10:05 AM
Changing our renewal terms
Hi, our renewal is coming up on December 1st. Before we sign again we'd like to talk about a two-year term, and whether
Needs you
Ines Grimaldi
10:05 AM
Link time entries to calendar events
Can time entries be created from my calendar events?
Needs you
Chidi Kovalenko
10:02 AM
Reset my password
I forgot my password, how do I reset it?
Sent by Ami
Anders Koll
10:02 AM
Need an invoice with our VAT number
Could you add our VAT ID to the October invoice? We need it for our accountant, and the one we received does not show
Ami drafted
Hana Morikawa
9:47 AM
Switching from monthly to annual
We would like to move to annual billing. Can you tell us what the prorated amount would be for this month?
Needs you
Ines Okafor
9:40 AM
A budget alert on projects
I'd love an alert when a project reaches 80 percent of its budget.
Sent by Ami
Lior Sefton
9:40 AM
Logo paste ignored by the new editor
Cannot paste a logo into an invoice note, the new editor ignores it.
Ami drafted
Asha Ibarra
9:36 AM
Pause the timer
Is there a pause button on the timer?
Sent by Ami
Selma Valdez
9:31 AM
Track time from my phone
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Chidi Nakagawa
9:33 AM
Timesheets vanished after the sync
All of last week's timesheets are gone after the overnight sync. This is urgent, we invoice today.
Needs you
Fabio Strand
9:30 AM
Share a report with a client
How do I share a report with a client?
Sent by Ami
Naomi Rowntree
9:28 AM
Where are my exports?
I pressed Export but I cannot find the file. Where do my exports go?
Sent by Ami
Paola Benedetti
9:22 AM
Second time asking about data deletion
This is the second time I am asking about deleting our data, and nobody has answered me yet. Please write back today.
Needs you
Luz Yardley
9:20 AM
Great support
Just wanted to say your support has been wonderful.
Sent by Ami
Yusuf Rahal
9:15 AM
Receipt went to the wrong email
Our receipts still go to someone who left the company. Can you send them to our finance address instead?
Sent by Ami
Zane Yamamoto
9:05 AM
Image paste broken in the new editor
Image paste is broken in the new invoice editor.
Ami drafted
Alba Thackeray
8:55 AM
Zapier connection
Do you have a Zapier connection?
Sent by Ami
Ilse Okafor
8:52 AM
Merge two projects
We made two projects for the same client, can they be merged?
Sent by Ami
Anselm Radcliffe
8:48 AM
Set an hourly rate per project
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Saoirse Okafor
8:48 AM
Set a weekly hours reminder
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Vera Gentile
8:46 AM
Import entries from a spreadsheet
Can I import time entries from a spreadsheet?
Sent by Ami
Agnes Okonkwo
8:40 AM
Best timesheets I've used
This is the best timesheet tool I've used in ten years of freelancing.
Sent by Ami
Abel Tennant
8:35 AM
Archive a finished project
How do I archive a project that is finished?
Sent by Ami
Perrin Novak
8:15 AM
Screenshot paste does nothing in invoices
Pasting a screenshot into an invoice does nothing since the new editor.
Ami drafted
Ravi Kasprzak
8:10 AM
Per-client reports
Can you add a report that groups hours by client?
Sent by Ami
Clio Winslow
8:12 AM
Whole team locked out
Nobody on our team of 15 can sign in since 8 this morning. We have a client deadline today.
Needs you
Zora Faulkner
8:05 AM
Invoice PDF cuts off the last line
The last line item is cut off in the PDF of our latest invoice.
Needs you
Elodie Sandoval
8:00 AM
Thank you for the quick answer
Thank you for the quick answer yesterday, it fixed everything.
Sent by Ami
Calla Rowntree
7:57 AM
Edit a time entry
I logged hours on the wrong day, can I edit the entry?
Sent by Ami
Jarek Strand
7:51 AM
Send an invoice to a client
How do I send an invoice to one of my clients?
Sent by Ami
Cedric Yamamoto
7:30 AM
Recurring invoices
Is there a way to set up an invoice that repeats every month?
Sent by Ami
Eero Salazar
7:20 AM
Can't paste images into invoices
Can't paste images into invoices
Ami drafted
Hallie Grimaldi
7:15 AM
You saved my launch
You saved my launch. The invoice fix came exactly when we needed it, thank you!
Sent by Ami
Yara Rowntree
7:03 AM
Download all my invoices
How can I download every invoice from this year?
Sent by Ami
Bastien Fenwick
6:50 AM
Invoice reminders by text message
Could invoices send a reminder by text message as well as email?
Sent by Ami
Emre Dunmore
6:33 AM
Rename a project
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Pablo Kettering
6:19 AM
Change the invoice currency
Can invoices be in euros instead of dollars?
Sent by Ami
Otti Tennant
6:13 AM
Add a tax rate to invoices
Where can I add tax to my invoices?
Sent by Ami
Linnea Ibarra
6:05 AM
Do you integrate with Jira?
Do you integrate with Jira? We track all our work there.
Sent by Ami
Bryn Yardley
5:58 AM
Change my email
How do I change the email address on my account?
Sent by Ami
Camille Duret
Yesterday
Do you offer a nonprofit discount?
We are a small nonprofit and wondered whether there is a discount for organizations like ours.
Needs you
Cosima Grimaldi
Yesterday
Team timesheet approvals
Could a manager approve timesheets before they go on an invoice?
Sent by Ami
Sunniva Abernathy
Yesterday
Timer keeps running after I stop it
I pressed stop on the timer and it kept counting for another hour.
Needs you
Emeka Nwosu
Yesterday
Can you fill in our security questionnaire?
Our procurement team needs a completed security questionnaire before we can renew. Can you fill in the attached form?
Needs you
Show more
Find
conversations, messages, pages
Menu
Find
```

**"charged" typed, the matches (390 px)** (`answer.html#find-results-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
inbox: /inbox/all, the first conversation open
inbox-list-phone: /inbox/all, the list alone, with the dock (390 px)
inbox: one pigeonhole's queue, /inbox/billing
inbox-list-phone: one pigeonhole's queue, /inbox/billing (390 px)
inbox: Nell Abara, "I was charged twice this month", what Ami checked and Ami's draft
inbox-conversation-phone: Nell Abara, "I was charged twice this month", what Ami checked and Ami's draft (390 px)
inbox: Nell Abara, "Sent, and the refund is on its way" with Undo (10), nothing sent yet, drawn for dec7
inbox-conversation-phone: Nell Abara, "Sent, and the refund is on its way" with Undo (10), nothing sent yet, drawn for dec7 (390 px)
inbox: Nell Abara, Ami's reply sent from "Ami at Bird Seed", approved by Wren, $58.00 refunded, drawn for dec7
inbox-conversation-phone: Nell Abara, Ami's reply sent from "Ami at Bird Seed", approved by Wren, $58.00 refunded, drawn for dec7 (390 px)
inbox: Nell Abara, "Take it from here", the draft set aside and an empty composer, drawn for dec7
inbox-conversation-phone: Nell Abara, "Take it from here", the draft set aside and an empty composer, drawn for dec7 (390 px)
inbox: Nell Abara, "The reply was not sent", the draft back with Try again, drawn for dec7
inbox-conversation-phone: Nell Abara, "The reply was not sent", the draft back with Try again, drawn for dec7 (390 px)
inbox: Nell Abara, a teammate approved the same draft first, "That can't be done now", drawn for dec7
inbox-conversation-phone: Nell Abara, a teammate approved the same draft first, "That can't be done now", drawn for dec7 (390 px)
inbox: Cedric Quennell, Ami 52% sure, "Needs you", no draft, Move offered, drawn for dec7
inbox-conversation-phone: Cedric Quennell, Ami 52% sure, "Needs you", no draft, Move offered, drawn for dec7 (390 px)
inbox: Nell Abara, the Snooze menu open (Later today, Tomorrow morning, Next Monday), drawn for dec7
context-menu-phone: Nell Abara, the Snooze sheet (Later today, Tomorrow morning, Next Monday), drawn for dec7 (390 px)
inbox: Billing, the Snoozed filter, one row "Snoozed until tomorrow, 9:00 AM", drawn for dec7
inbox-list-phone: Billing, the Snoozed filter, one row "Snoozed until tomorrow, 9:00 AM", drawn for dec7 (390 px)
inbox: Nell Abara, the Move menu open, listing the other pigeonholes, drawn for dec7
context-menu-phone: Nell Abara, the Move sheet, listing the other pigeonholes, drawn for dec7 (390 px)
inbox: Find, "charged" typed, Nell Abara's conversation found, drawn for dec7
inbox: Find, no match, "No matches", drawn for dec7
inbox: Kind words on the Needs you filter, nothing waiting, drawn for dec7
inbox-list-phone: Kind words on the Needs you filter, nothing waiting, drawn for dec7 (390 px)
inbox: Ami paused, Nell Abara's conversation with no draft, the composer still works, drawn for dec7
inbox-conversation-phone: Ami paused, Nell Abara's conversation with no draft, the composer still works, drawn for dec7 (390 px)
inbox: a done conversation, "Marked done" and Reopen, from the Done filter
inbox: a done conversation, "Marked done" and Reopen, from the Done filter (390 px)
page-menu-phone: the Pages sheet (390 px)
bottom-menu-phone: the Menu sheet (390 px)
find-phone: the Find sheet, empty (390 px)
find-phone: "charged" typed, the matches (390 px)
find-phone: no match, "No matches" (390 px)
inbox: Fledgling, 16 conversations left this month (drawn for billing)
inbox: Fledgling, 16 conversations left this month (drawn for billing) (390 px)
inbox: Fledgling, this month's 100 conversations used (drawn for billing)
inbox: the last payment didn't go through (drawn for billing)
inbox: the last payment didn't go through (drawn for billing) (390 px)
inbox: Kwame's view, the team over Fledgling's 2 seats (drawn for billing)
inbox: Kwame's view, the team over Fledgling's 2 seats (drawn for billing) (390 px)
inbox: the Flock trial ends in 3 days without a card, "Add a card", drawn for dec7
inbox-list-phone: the Flock trial ends in 3 days without a card, "Add a card", drawn for dec7 (390 px)
app-not-found: signed in, "That page isn't here" with Back to the inbox, drawn for dec7
app-not-found-phone: signed in, "That page isn't here" with Back to the inbox, drawn for dec7 (390 px)
app-error: "Something went wrong on our side", Refresh, drawn for dec7
app-error-phone: "Something went wrong on our side", Refresh, drawn for dec7 (390 px)
inbox-list-phone: Fledgling, this month's 100 conversations used (390 px, drawn for billing)
Skip to content
Pages
Inbox
61 open
All
Needs you
Ami handled
Snoozed
Done
Oskar Oyelowo
10:36 AM
How do I invite a teammate?
Hi, how do I invite a teammate to our workspace?
Sent by Ami
Nell Abara
10:31 AM
I was charged twice this month
Hi, I just looked at our card statement and Bird Seed charged us twice on November 3rd. Same amount both times. Can you
Ami drafted
Cedric Quennell
10:20 AM
Different rates for weekends
We bill weekend work at a higher rate. Could the rate depend on the day?
Needs you
Bastien Gentile
10:16 AM
Remove a client
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Naomi Quiroga
10:14 AM
Add a second admin
Can another person manage billing for us?
Sent by Ami
Edda Bellweather
10:10 AM
Thanks to the whole team
Thanks to the whole team for the new invoice layout, our clients love it.
Sent by Ami
Viktor Elmgren
10:05 AM
Changing our renewal terms
Hi, our renewal is coming up on December 1st. Before we sign again we'd like to talk about a two-year term, and whether
Needs you
Ines Grimaldi
10:05 AM
Link time entries to calendar events
Can time entries be created from my calendar events?
Needs you
Chidi Kovalenko
10:02 AM
Reset my password
I forgot my password, how do I reset it?
Sent by Ami
Anders Koll
10:02 AM
Need an invoice with our VAT number
Could you add our VAT ID to the October invoice? We need it for our accountant, and the one we received does not show
Ami drafted
Hana Morikawa
9:47 AM
Switching from monthly to annual
We would like to move to annual billing. Can you tell us what the prorated amount would be for this month?
Needs you
Ines Okafor
9:40 AM
A budget alert on projects
I'd love an alert when a project reaches 80 percent of its budget.
Sent by Ami
Lior Sefton
9:40 AM
Logo paste ignored by the new editor
Cannot paste a logo into an invoice note, the new editor ignores it.
Ami drafted
Asha Ibarra
9:36 AM
Pause the timer
Is there a pause button on the timer?
Sent by Ami
Selma Valdez
9:31 AM
Track time from my phone
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Chidi Nakagawa
9:33 AM
Timesheets vanished after the sync
All of last week's timesheets are gone after the overnight sync. This is urgent, we invoice today.
Needs you
Fabio Strand
9:30 AM
Share a report with a client
How do I share a report with a client?
Sent by Ami
Naomi Rowntree
9:28 AM
Where are my exports?
I pressed Export but I cannot find the file. Where do my exports go?
Sent by Ami
Paola Benedetti
9:22 AM
Second time asking about data deletion
This is the second time I am asking about deleting our data, and nobody has answered me yet. Please write back today.
Needs you
Luz Yardley
9:20 AM
Great support
Just wanted to say your support has been wonderful.
Sent by Ami
Yusuf Rahal
9:15 AM
Receipt went to the wrong email
Our receipts still go to someone who left the company. Can you send them to our finance address instead?
Sent by Ami
Zane Yamamoto
9:05 AM
Image paste broken in the new editor
Image paste is broken in the new invoice editor.
Ami drafted
Alba Thackeray
8:55 AM
Zapier connection
Do you have a Zapier connection?
Sent by Ami
Ilse Okafor
8:52 AM
Merge two projects
We made two projects for the same client, can they be merged?
Sent by Ami
Anselm Radcliffe
8:48 AM
Set an hourly rate per project
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Saoirse Okafor
8:48 AM
Set a weekly hours reminder
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Vera Gentile
8:46 AM
Import entries from a spreadsheet
Can I import time entries from a spreadsheet?
Sent by Ami
Agnes Okonkwo
8:40 AM
Best timesheets I've used
This is the best timesheet tool I've used in ten years of freelancing.
Sent by Ami
Abel Tennant
8:35 AM
Archive a finished project
How do I archive a project that is finished?
Sent by Ami
Perrin Novak
8:15 AM
Screenshot paste does nothing in invoices
Pasting a screenshot into an invoice does nothing since the new editor.
Ami drafted
Ravi Kasprzak
8:10 AM
Per-client reports
Can you add a report that groups hours by client?
Sent by Ami
Clio Winslow
8:12 AM
Whole team locked out
Nobody on our team of 15 can sign in since 8 this morning. We have a client deadline today.
Needs you
Zora Faulkner
8:05 AM
Invoice PDF cuts off the last line
The last line item is cut off in the PDF of our latest invoice.
Needs you
Elodie Sandoval
8:00 AM
Thank you for the quick answer
Thank you for the quick answer yesterday, it fixed everything.
Sent by Ami
Calla Rowntree
7:57 AM
Edit a time entry
I logged hours on the wrong day, can I edit the entry?
Sent by Ami
Jarek Strand
7:51 AM
Send an invoice to a client
How do I send an invoice to one of my clients?
Sent by Ami
Cedric Yamamoto
7:30 AM
Recurring invoices
Is there a way to set up an invoice that repeats every month?
Sent by Ami
Eero Salazar
7:20 AM
Can't paste images into invoices
Can't paste images into invoices
Ami drafted
Hallie Grimaldi
7:15 AM
You saved my launch
You saved my launch. The invoice fix came exactly when we needed it, thank you!
Sent by Ami
Yara Rowntree
7:03 AM
Download all my invoices
How can I download every invoice from this year?
Sent by Ami
Bastien Fenwick
6:50 AM
Invoice reminders by text message
Could invoices send a reminder by text message as well as email?
Sent by Ami
Emre Dunmore
6:33 AM
Rename a project
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Pablo Kettering
6:19 AM
Change the invoice currency
Can invoices be in euros instead of dollars?
Sent by Ami
Otti Tennant
6:13 AM
Add a tax rate to invoices
Where can I add tax to my invoices?
Sent by Ami
Linnea Ibarra
6:05 AM
Do you integrate with Jira?
Do you integrate with Jira? We track all our work there.
Sent by Ami
Bryn Yardley
5:58 AM
Change my email
How do I change the email address on my account?
Sent by Ami
Camille Duret
Yesterday
Do you offer a nonprofit discount?
We are a small nonprofit and wondered whether there is a discount for organizations like ours.
Needs you
Cosima Grimaldi
Yesterday
Team timesheet approvals
Could a manager approve timesheets before they go on an invoice?
Sent by Ami
Sunniva Abernathy
Yesterday
Timer keeps running after I stop it
I pressed stop on the timer and it kept counting for another hour.
Needs you
Emeka Nwosu
Yesterday
Can you fill in our security questionnaire?
Our procurement team needs a completed security questionnaire before we can renew. Can you fill in the attached form?
Needs you
Show more
Find
conversations, messages, pages
Menu
Find
I was charged twice this month
Nell Abara
```

### inbox

*screen.* 



Root classes: `pg-shell`.

Built from: App shell.

**/inbox/all, the first conversation open** (`answer.html#inbox`, 1440×1000)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
inbox: /inbox/all, the first conversation open
inbox-list-phone: /inbox/all, the list alone, with the dock (390 px)
inbox: one pigeonhole's queue, /inbox/billing
inbox-list-phone: one pigeonhole's queue, /inbox/billing (390 px)
inbox: Nell Abara, "I was charged twice this month", what Ami checked and Ami's draft
inbox-conversation-phone: Nell Abara, "I was charged twice this month", what Ami checked and Ami's draft (390 px)
inbox: Nell Abara, "Sent, and the refund is on its way" with Undo (10), nothing sent yet, drawn for dec7
inbox-conversation-phone: Nell Abara, "Sent, and the refund is on its way" with Undo (10), nothing sent yet, drawn for dec7 (390 px)
inbox: Nell Abara, Ami's reply sent from "Ami at Bird Seed", approved by Wren, $58.00 refunded, drawn for dec7
inbox-conversation-phone: Nell Abara, Ami's reply sent from "Ami at Bird Seed", approved by Wren, $58.00 refunded, drawn for dec7 (390 px)
inbox: Nell Abara, "Take it from here", the draft set aside and an empty composer, drawn for dec7
inbox-conversation-phone: Nell Abara, "Take it from here", the draft set aside and an empty composer, drawn for dec7 (390 px)
inbox: Nell Abara, "The reply was not sent", the draft back with Try again, drawn for dec7
inbox-conversation-phone: Nell Abara, "The reply was not sent", the draft back with Try again, drawn for dec7 (390 px)
inbox: Nell Abara, a teammate approved the same draft first, "That can't be done now", drawn for dec7
inbox-conversation-phone: Nell Abara, a teammate approved the same draft first, "That can't be done now", drawn for dec7 (390 px)
inbox: Cedric Quennell, Ami 52% sure, "Needs you", no draft, Move offered, drawn for dec7
inbox-conversation-phone: Cedric Quennell, Ami 52% sure, "Needs you", no draft, Move offered, drawn for dec7 (390 px)
inbox: Nell Abara, the Snooze menu open (Later today, Tomorrow morning, Next Monday), drawn for dec7
context-menu-phone: Nell Abara, the Snooze sheet (Later today, Tomorrow morning, Next Monday), drawn for dec7 (390 px)
inbox: Billing, the Snoozed filter, one row "Snoozed until tomorrow, 9:00 AM", drawn for dec7
inbox-list-phone: Billing, the Snoozed filter, one row "Snoozed until tomorrow, 9:00 AM", drawn for dec7 (390 px)
inbox: Nell Abara, the Move menu open, listing the other pigeonholes, drawn for dec7
context-menu-phone: Nell Abara, the Move sheet, listing the other pigeonholes, drawn for dec7 (390 px)
inbox: Find, "charged" typed, Nell Abara's conversation found, drawn for dec7
inbox: Find, no match, "No matches", drawn for dec7
inbox: Kind words on the Needs you filter, nothing waiting, drawn for dec7
inbox-list-phone: Kind words on the Needs you filter, nothing waiting, drawn for dec7 (390 px)
inbox: Ami paused, Nell Abara's conversation with no draft, the composer still works, drawn for dec7
inbox-conversation-phone: Ami paused, Nell Abara's conversation with no draft, the composer still works, drawn for dec7 (390 px)
inbox: a done conversation, "Marked done" and Reopen, from the Done filter
inbox: a done conversation, "Marked done" and Reopen, from the Done filter (390 px)
page-menu-phone: the Pages sheet (390 px)
bottom-menu-phone: the Menu sheet (390 px)
find-phone: the Find sheet, empty (390 px)
find-phone: "charged" typed, the matches (390 px)
find-phone: no match, "No matches" (390 px)
inbox: Fledgling, 16 conversations left this month (drawn for billing)
inbox: Fledgling, 16 conversations left this month (drawn for billing) (390 px)
inbox: Fledgling, this month's 100 conversations used (drawn for billing)
inbox: the last payment didn't go through (drawn for billing)
inbox: the last payment didn't go through (drawn for billing) (390 px)
inbox: Kwame's view, the team over Fledgling's 2 seats (drawn for billing)
inbox: Kwame's view, the team over Fledgling's 2 seats (drawn for billing) (390 px)
inbox: the Flock trial ends in 3 days without a card, "Add a card", drawn for dec7
inbox-list-phone: the Flock trial ends in 3 days without a card, "Add a card", drawn for dec7 (390 px)
app-not-found: signed in, "That page isn't here" with Back to the inbox, drawn for dec7
app-not-found-phone: signed in, "That page isn't here" with Back to the inbox, drawn for dec7 (390 px)
app-error: "Something went wrong on our side", Refresh, drawn for dec7
app-error-phone: "Something went wrong on our side", Refresh, drawn for dec7 (390 px)
inbox-list-phone: Fledgling, this month's 100 conversations used (390 px, drawn for billing)
Skip to content
pigeon
Inbox
61
Flocks
3
Ami
6 drafts
Connectors
6 of 6
PIGEONHOLES
Edit
Bug
12
Billing
7
How-to
23
Feature request
9
Urgent
2
Needs a human
3
Kind words
5
Shooed
64
+
New pigeonhole
Ami is working
38 answered alone today. 6 drafts wait for you.
Feedback
0
WC
Wren Castellanos
Head of customers
Inbox
61 open
All
Needs you
Ami handled
Snoozed
Done
Oskar Oyelowo
10:36 AM
How do I invite a teammate?
Hi, how do I invite a teammate to our workspace?
Sent by Ami
Nell Abara
10:31 AM
I was charged twice this month
Hi, I just looked at our card statement and Bird Seed charged us twice on November 3rd. Same amount both times. Can you
Ami drafted
Cedric Quennell
10:20 AM
Different rates for weekends
We bill weekend work at a higher rate. Could the rate depend on the day?
Needs you
Bastien Gentile
10:16 AM
Remove a client
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Naomi Quiroga
10:14 AM
Add a second admin
Can another person manage billing for us?
Sent by Ami
Edda Bellweather
10:10 AM
Thanks to the whole team
Thanks to the whole team for the new invoice layout, our clients love it.
Sent by Ami
Viktor Elmgren
10:05 AM
Changing our renewal terms
Hi, our renewal is coming up on December 1st. Before we sign again we'd like to talk about a two-year term, and whether
Needs you
Ines Grimaldi
10:05 AM
Link time entries to calendar events
Can time entries be created from my calendar events?
Needs you
Chidi Kovalenko
10:02 AM
Reset my password
I forgot my password, how do I reset it?
Sent by Ami
Anders Koll
10:02 AM
Need an invoice with our VAT number
Could you add our VAT ID to the October invoice? We need it for our accountant, and the one we received does not show
Ami drafted
Hana Morikawa
9:47 AM
Switching from monthly to annual
We would like to move to annual billing. Can you tell us what the prorated amount would be for this month?
Needs you
Ines Okafor
9:40 AM
A budget alert on projects
I'd love an alert when a project reaches 80 percent of its budget.
Sent by Ami
Lior Sefton
9:40 AM
Logo paste ignored by the new editor
Cannot paste a logo into an invoice note, the new editor ignores it.
Ami drafted
Asha Ibarra
9:36 AM
Pause the timer
Is there a pause button on the timer?
Sent by Ami
Selma Valdez
9:31 AM
Track time from my phone
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Chidi Nakagawa
9:33 AM
Timesheets vanished after the sync
All of last week's timesheets are gone after the overnight sync. This is urgent, we invoice today.
Needs you
Fabio Strand
9:30 AM
Share a report with a client
How do I share a report with a client?
Sent by Ami
Naomi Rowntree
9:28 AM
Where are my exports?
I pressed Export but I cannot find the file. Where do my exports go?
Sent by Ami
Paola Benedetti
9:22 AM
Second time asking about data deletion
This is the second time I am asking about deleting our data, and nobody has answered me yet. Please write back today.
Needs you
Luz Yardley
9:20 AM
Great support
Just wanted to say your support has been wonderful.
Sent by Ami
Yusuf Rahal
9:15 AM
Receipt went to the wrong email
Our receipts still go to someone who left the company. Can you send them to our finance address instead?
Sent by Ami
Zane Yamamoto
9:05 AM
Image paste broken in the new editor
Image paste is broken in the new invoice editor.
Ami drafted
Alba Thackeray
8:55 AM
Zapier connection
Do you have a Zapier connection?
Sent by Ami
Ilse Okafor
8:52 AM
Merge two projects
We made two projects for the same client, can they be merged?
Sent by Ami
Anselm Radcliffe
8:48 AM
Set an hourly rate per project
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Saoirse Okafor
8:48 AM
Set a weekly hours reminder
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Vera Gentile
8:46 AM
Import entries from a spreadsheet
Can I import time entries from a spreadsheet?
Sent by Ami
Agnes Okonkwo
8:40 AM
Best timesheets I've used
This is the best timesheet tool I've used in ten years of freelancing.
Sent by Ami
Abel Tennant
8:35 AM
Archive a finished project
How do I archive a project that is finished?
Sent by Ami
Perrin Novak
8:15 AM
Screenshot paste does nothing in invoices
Pasting a screenshot into an invoice does nothing since the new editor.
Ami drafted
Ravi Kasprzak
8:10 AM
Per-client reports
Can you add a report that groups hours by client?
Sent by Ami
Clio Winslow
8:12 AM
Whole team locked out
Nobody on our team of 15 can sign in since 8 this morning. We have a client deadline today.
Needs you
Zora Faulkner
8:05 AM
Invoice PDF cuts off the last line
The last line item is cut off in the PDF of our latest invoice.
Needs you
Elodie Sandoval
8:00 AM
Thank you for the quick answer
Thank you for the quick answer yesterday, it fixed everything.
Sent by Ami
Calla Rowntree
7:57 AM
Edit a time entry
I logged hours on the wrong day, can I edit the entry?
Sent by Ami
Jarek Strand
7:51 AM
Send an invoice to a client
How do I send an invoice to one of my clients?
Sent by Ami
Cedric Yamamoto
7:30 AM
Recurring invoices
Is there a way to set up an invoice that repeats every month?
Sent by Ami
Eero Salazar
7:20 AM
Can't paste images into invoices
Can't paste images into invoices
Ami drafted
Hallie Grimaldi
7:15 AM
You saved my launch
You saved my launch. The invoice fix came exactly when we needed it, thank you!
Sent by Ami
Yara Rowntree
7:03 AM
Download all my invoices
How can I download every invoice from this year?
Sent by Ami
Bastien Fenwick
6:50 AM
Invoice reminders by text message
Could invoices send a reminder by text message as well as email?
Sent by Ami
Emre Dunmore
6:33 AM
Rename a project
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Pablo Kettering
6:19 AM
Change the invoice currency
Can invoices be in euros instead of dollars?
Sent by Ami
Otti Tennant
6:13 AM
Add a tax rate to invoices
Where can I add tax to my invoices?
Sent by Ami
Linnea Ibarra
6:05 AM
Do you integrate with Jira?
Do you integrate with Jira? We track all our work there.
Sent by Ami
Bryn Yardley
5:58 AM
Change my email
How do I change the email address on my account?
Sent by Ami
Camille Duret
Yesterday
Do you offer a nonprofit discount?
We are a small nonprofit and wondered whether there is a discount for organizations like ours.
Needs you
Cosima Grimaldi
Yesterday
Team timesheet approvals
Could a manager approve timesheets before they go on an invoice?
Sent by Ami
Sunniva Abernathy
Yesterday
Timer keeps running after I stop it
I pressed stop on the timer and it kept counting for another hour.
Needs you
Emeka Nwosu
Yesterday
Can you fill in our security questionnaire?
Our procurement team needs a completed security questionnaire before we can renew. Can you fill in the attached form?
Needs you
Show more
How do I invite a teammate?
How-to
Sorted by Ami, 95% sure
Done
Snooze
Move
Oskar Oyelowo
10:36 AM via Gmail
Hi, how do I invite a teammate to our workspace?
Ami
10:38 AM
Hi Oskar, in Bird Seed open Settings, then People, and choose Add a person. They get an email and join with one click.
Ami answered this
If nothing else is needed, mark it done. It opens again if Oskar Oyelowo writes back.
Mark done
Write the reply
Ask Ami for a starting point
OO
Oskar Oyelowo
oskar.oyelowo@mailoskaroyelo.example
Plan
Not checked yet
Customer since
Not checked yet
Conversations
1
Last rating
None yet
```

**the inbox right after onboarding** (`first-run.html#inbox-after-onboarding`, 1440×1000)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
sign-in: /sign-in, signed out
sign-in: /sign-in, signed out (390 px)
sign-in-sent: "Check your email" after Send link
sign-in-sent: "Check your email" after Send link (390 px)
sign-in-expired: a link that cannot be used (/sign-in#token=…)
sign-in-expired: a link that cannot be used (/sign-in#token=…) (390 px)
onboarding-address: step 1, "Your inbox", nothing entered
onboarding-address: step 1, "Your inbox", nothing entered (390 px)
onboarding-address: Gmail connected, the past mail and the history choice
onboarding-address: Gmail connected, the past mail and the history choice (390 px)
onboarding-pigeonholes: step 2 with the seed's read
onboarding-pigeonholes: step 2 with the seed's read (390 px)
onboarding-pigeonholes: step 2 after the Gmail trip, the fake inbox read
onboarding-pigeonholes: step 2 after the Gmail trip, the fake inbox read (390 px)
onboarding-connectors: step 3, 0 of 3 connected
onboarding-connectors: step 3, 0 of 3 connected (390 px)
onboarding-autonomy: step 4, "The leash"
onboarding-autonomy: step 4, "The leash" (390 px)
onboarding-done: "All set", "Ami is in the air."
onboarding-done: "All set", "Ami is in the air." (390 px)
inbox: the inbox right after onboarding
inbox: the inbox right after onboarding (390 px)
Skip to content
pigeon
Inbox
61
Flocks
3
Ami
6 drafts
Connectors
2 of 6
PIGEONHOLES
Edit
Bug
12
Billing
7
How-to
23
Feature request
9
Urgent
2
Needs a human
3
Kind words
5
Shooed
64
+
New pigeonhole
Ami is working
38 answered alone today. 6 drafts wait for you.
Feedback
0
WC
Wren Castellanos
Head of customers
Inbox
61 open
All
Needs you
Ami handled
Snoozed
Done
Oskar Oyelowo
10:36 AM
How do I invite a teammate?
Hi, how do I invite a teammate to our workspace?
Sent by Ami
Nell Abara
10:31 AM
I was charged twice this month
Hi, I just looked at our card statement and Bird Seed charged us twice on November 3rd. Same amount both times. Can you
Ami drafted
Cedric Quennell
10:20 AM
Different rates for weekends
We bill weekend work at a higher rate. Could the rate depend on the day?
Needs you
Bastien Gentile
10:16 AM
Remove a client
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Naomi Quiroga
10:14 AM
Add a second admin
Can another person manage billing for us?
Sent by Ami
Edda Bellweather
10:10 AM
Thanks to the whole team
Thanks to the whole team for the new invoice layout, our clients love it.
Sent by Ami
Viktor Elmgren
10:05 AM
Changing our renewal terms
Hi, our renewal is coming up on December 1st. Before we sign again we'd like to talk about a two-year term, and whether
Needs you
Ines Grimaldi
10:05 AM
Link time entries to calendar events
Can time entries be created from my calendar events?
Needs you
Chidi Kovalenko
10:02 AM
Reset my password
I forgot my password, how do I reset it?
Sent by Ami
Anders Koll
10:02 AM
Need an invoice with our VAT number
Could you add our VAT ID to the October invoice? We need it for our accountant, and the one we received does not show
Ami drafted
Hana Morikawa
9:47 AM
Switching from monthly to annual
We would like to move to annual billing. Can you tell us what the prorated amount would be for this month?
Needs you
Ines Okafor
9:40 AM
A budget alert on projects
I'd love an alert when a project reaches 80 percent of its budget.
Sent by Ami
Lior Sefton
9:40 AM
Logo paste ignored by the new editor
Cannot paste a logo into an invoice note, the new editor ignores it.
Ami drafted
Asha Ibarra
9:36 AM
Pause the timer
Is there a pause button on the timer?
Sent by Ami
Selma Valdez
9:31 AM
Track time from my phone
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Chidi Nakagawa
9:33 AM
Timesheets vanished after the sync
All of last week's timesheets are gone after the overnight sync. This is urgent, we invoice today.
Needs you
Fabio Strand
9:30 AM
Share a report with a client
How do I share a report with a client?
Sent by Ami
Naomi Rowntree
9:28 AM
Where are my exports?
I pressed Export but I cannot find the file. Where do my exports go?
Sent by Ami
Paola Benedetti
9:22 AM
Second time asking about data deletion
This is the second time I am asking about deleting our data, and nobody has answered me yet. Please write back today.
Needs you
Luz Yardley
9:20 AM
Great support
Just wanted to say your support has been wonderful.
Sent by Ami
Yusuf Rahal
9:15 AM
Receipt went to the wrong email
Our receipts still go to someone who left the company. Can you send them to our finance address instead?
Sent by Ami
Zane Yamamoto
9:05 AM
Image paste broken in the new editor
Image paste is broken in the new invoice editor.
Ami drafted
Alba Thackeray
8:55 AM
Zapier connection
Do you have a Zapier connection?
Sent by Ami
Ilse Okafor
8:52 AM
Merge two projects
We made two projects for the same client, can they be merged?
Sent by Ami
Anselm Radcliffe
8:48 AM
Set an hourly rate per project
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Saoirse Okafor
8:48 AM
Set a weekly hours reminder
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Vera Gentile
8:46 AM
Import entries from a spreadsheet
Can I import time entries from a spreadsheet?
Sent by Ami
Agnes Okonkwo
8:40 AM
Best timesheets I've used
This is the best timesheet tool I've used in ten years of freelancing.
Sent by Ami
Abel Tennant
8:35 AM
Archive a finished project
How do I archive a project that is finished?
Sent by Ami
Perrin Novak
8:15 AM
Screenshot paste does nothing in invoices
Pasting a screenshot into an invoice does nothing since the new editor.
Ami drafted
Ravi Kasprzak
8:10 AM
Per-client reports
Can you add a report that groups hours by client?
Sent by Ami
Clio Winslow
8:12 AM
Whole team locked out
Nobody on our team of 15 can sign in since 8 this morning. We have a client deadline today.
Needs you
Zora Faulkner
8:05 AM
Invoice PDF cuts off the last line
The last line item is cut off in the PDF of our latest invoice.
Needs you
Elodie Sandoval
8:00 AM
Thank you for the quick answer
Thank you for the quick answer yesterday, it fixed everything.
Sent by Ami
Calla Rowntree
7:57 AM
Edit a time entry
I logged hours on the wrong day, can I edit the entry?
Sent by Ami
Jarek Strand
7:51 AM
Send an invoice to a client
How do I send an invoice to one of my clients?
Sent by Ami
Cedric Yamamoto
7:30 AM
Recurring invoices
Is there a way to set up an invoice that repeats every month?
Sent by Ami
Eero Salazar
7:20 AM
Can't paste images into invoices
Can't paste images into invoices
Ami drafted
Hallie Grimaldi
7:15 AM
You saved my launch
You saved my launch. The invoice fix came exactly when we needed it, thank you!
Sent by Ami
Yara Rowntree
7:03 AM
Download all my invoices
How can I download every invoice from this year?
Sent by Ami
Bastien Fenwick
6:50 AM
Invoice reminders by text message
Could invoices send a reminder by text message as well as email?
Sent by Ami
Emre Dunmore
6:33 AM
Rename a project
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Pablo Kettering
6:19 AM
Change the invoice currency
Can invoices be in euros instead of dollars?
Sent by Ami
Otti Tennant
6:13 AM
Add a tax rate to invoices
Where can I add tax to my invoices?
Sent by Ami
Linnea Ibarra
6:05 AM
Do you integrate with Jira?
Do you integrate with Jira? We track all our work there.
Sent by Ami
Bryn Yardley
5:58 AM
Change my email
How do I change the email address on my account?
Sent by Ami
Camille Duret
Yesterday
Do you offer a nonprofit discount?
We are a small nonprofit and wondered whether there is a discount for organizations like ours.
Needs you
Cosima Grimaldi
Yesterday
Team timesheet approvals
Could a manager approve timesheets before they go on an invoice?
Sent by Ami
Sunniva Abernathy
Yesterday
Timer keeps running after I stop it
I pressed stop on the timer and it kept counting for another hour.
Needs you
Emeka Nwosu
Yesterday
Can you fill in our security questionnaire?
Our procurement team needs a completed security questionnaire before we can renew. Can you fill in the attached form?
Needs you
Show more
How do I invite a teammate?
How-to
Sorted by Ami, 95% sure
Done
Snooze
Move
Oskar Oyelowo
10:36 AM via Gmail
Hi, how do I invite a teammate to our workspace?
Ami
10:38 AM
Hi Oskar, in Bird Seed open Settings, then People, and choose Add a person. They get an email and join with one click.
Ami answered this
If nothing else is needed, mark it done. It opens again if Oskar Oyelowo writes back.
Mark done
Write the reply
Ask Ami for a starting point
OO
Oskar Oyelowo
oskar.oyelowo@mailoskaroyelo.example
Plan
Not checked yet
Customer since
Not checked yet
Conversations
1
Last rating
None yet
```

### inbox-conversation-phone

*screen.* 



Root classes: `pg-shell`.

Built from: App shell.

**Nell Abara, "I was charged twice this month", what Ami checked and Ami's draft (390 px)** (`answer.html#inbox-draft-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
inbox: /inbox/all, the first conversation open
inbox-list-phone: /inbox/all, the list alone, with the dock (390 px)
inbox: one pigeonhole's queue, /inbox/billing
inbox-list-phone: one pigeonhole's queue, /inbox/billing (390 px)
inbox: Nell Abara, "I was charged twice this month", what Ami checked and Ami's draft
inbox-conversation-phone: Nell Abara, "I was charged twice this month", what Ami checked and Ami's draft (390 px)
inbox: Nell Abara, "Sent, and the refund is on its way" with Undo (10), nothing sent yet, drawn for dec7
inbox-conversation-phone: Nell Abara, "Sent, and the refund is on its way" with Undo (10), nothing sent yet, drawn for dec7 (390 px)
inbox: Nell Abara, Ami's reply sent from "Ami at Bird Seed", approved by Wren, $58.00 refunded, drawn for dec7
inbox-conversation-phone: Nell Abara, Ami's reply sent from "Ami at Bird Seed", approved by Wren, $58.00 refunded, drawn for dec7 (390 px)
inbox: Nell Abara, "Take it from here", the draft set aside and an empty composer, drawn for dec7
inbox-conversation-phone: Nell Abara, "Take it from here", the draft set aside and an empty composer, drawn for dec7 (390 px)
inbox: Nell Abara, "The reply was not sent", the draft back with Try again, drawn for dec7
inbox-conversation-phone: Nell Abara, "The reply was not sent", the draft back with Try again, drawn for dec7 (390 px)
inbox: Nell Abara, a teammate approved the same draft first, "That can't be done now", drawn for dec7
inbox-conversation-phone: Nell Abara, a teammate approved the same draft first, "That can't be done now", drawn for dec7 (390 px)
inbox: Cedric Quennell, Ami 52% sure, "Needs you", no draft, Move offered, drawn for dec7
inbox-conversation-phone: Cedric Quennell, Ami 52% sure, "Needs you", no draft, Move offered, drawn for dec7 (390 px)
inbox: Nell Abara, the Snooze menu open (Later today, Tomorrow morning, Next Monday), drawn for dec7
context-menu-phone: Nell Abara, the Snooze sheet (Later today, Tomorrow morning, Next Monday), drawn for dec7 (390 px)
inbox: Billing, the Snoozed filter, one row "Snoozed until tomorrow, 9:00 AM", drawn for dec7
inbox-list-phone: Billing, the Snoozed filter, one row "Snoozed until tomorrow, 9:00 AM", drawn for dec7 (390 px)
inbox: Nell Abara, the Move menu open, listing the other pigeonholes, drawn for dec7
context-menu-phone: Nell Abara, the Move sheet, listing the other pigeonholes, drawn for dec7 (390 px)
inbox: Find, "charged" typed, Nell Abara's conversation found, drawn for dec7
inbox: Find, no match, "No matches", drawn for dec7
inbox: Kind words on the Needs you filter, nothing waiting, drawn for dec7
inbox-list-phone: Kind words on the Needs you filter, nothing waiting, drawn for dec7 (390 px)
inbox: Ami paused, Nell Abara's conversation with no draft, the composer still works, drawn for dec7
inbox-conversation-phone: Ami paused, Nell Abara's conversation with no draft, the composer still works, drawn for dec7 (390 px)
inbox: a done conversation, "Marked done" and Reopen, from the Done filter
inbox: a done conversation, "Marked done" and Reopen, from the Done filter (390 px)
page-menu-phone: the Pages sheet (390 px)
bottom-menu-phone: the Menu sheet (390 px)
find-phone: the Find sheet, empty (390 px)
find-phone: "charged" typed, the matches (390 px)
find-phone: no match, "No matches" (390 px)
inbox: Fledgling, 16 conversations left this month (drawn for billing)
inbox: Fledgling, 16 conversations left this month (drawn for billing) (390 px)
inbox: Fledgling, this month's 100 conversations used (drawn for billing)
inbox: the last payment didn't go through (drawn for billing)
inbox: the last payment didn't go through (drawn for billing) (390 px)
inbox: Kwame's view, the team over Fledgling's 2 seats (drawn for billing)
inbox: Kwame's view, the team over Fledgling's 2 seats (drawn for billing) (390 px)
inbox: the Flock trial ends in 3 days without a card, "Add a card", drawn for dec7
inbox-list-phone: the Flock trial ends in 3 days without a card, "Add a card", drawn for dec7 (390 px)
app-not-found: signed in, "That page isn't here" with Back to the inbox, drawn for dec7
app-not-found-phone: signed in, "That page isn't here" with Back to the inbox, drawn for dec7 (390 px)
app-error: "Something went wrong on our side", Refresh, drawn for dec7
app-error-phone: "Something went wrong on our side", Refresh, drawn for dec7 (390 px)
inbox-list-phone: Fledgling, this month's 100 conversations used (390 px, drawn for billing)
Skip to content
Pages
Back to Billing
I was charged twice this month
Billing
Sorted by Ami, 98% sure
Assigned to Wren
Done
Snooze
Move
Nell Abara at Fieldnote Studio
10:31 AM via Gmail
Hi, I just looked at our card statement and Bird Seed charged us twice on November 3rd. Same amount both times. Can you check and refund one of them? Thanks!
WHAT AMI CHECKED
Stripe
Two charges of $58.00 on Nov 3. The second is a retry of a payment that had already succeeded.
Notion
Refund policy page: duplicate charges are refunded in full, no approval needed under $200.
History
No earlier billing problems. Customer since March 2025.
Ami's draft
Billing is set to Ask first
Hi Nell, you're right, and I'm sorry about that. A payment retry on November 3rd charged your card a second time even though the first had gone through. I've refunded the duplicate $58.00, and it should reach your card in 3 to 5 business days. Nothing else on your account has changed.
Also refund $58.00 in Stripe when this sends
Edit draft
Take it from here
NA
Nell Abara
Fieldnote Studio
nell.abara@fieldnote.example
Plan
Studio, 2 seats
Customer since
Mar 2025
Conversations
4
Last rating
Great
CONNECTED
Stripe customer
2 charges this month
Slack channel
#fieldnote-studio
EARLIER
How do I invite a teammate?
Answered by Ami, Oct 12
Dark mode, please
In a flock of 9, Sep 30
Approve and send
Find
conversations, messages, pages
Menu
```

**Nell Abara, "Sent, and the refund is on its way" with Undo (10), nothing sent yet, drawn f** (`answer.html#inbox-sent-undo-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
inbox: /inbox/all, the first conversation open
inbox-list-phone: /inbox/all, the list alone, with the dock (390 px)
inbox: one pigeonhole's queue, /inbox/billing
inbox-list-phone: one pigeonhole's queue, /inbox/billing (390 px)
inbox: Nell Abara, "I was charged twice this month", what Ami checked and Ami's draft
inbox-conversation-phone: Nell Abara, "I was charged twice this month", what Ami checked and Ami's draft (390 px)
inbox: Nell Abara, "Sent, and the refund is on its way" with Undo (10), nothing sent yet, drawn for dec7
inbox-conversation-phone: Nell Abara, "Sent, and the refund is on its way" with Undo (10), nothing sent yet, drawn for dec7 (390 px)
inbox: Nell Abara, Ami's reply sent from "Ami at Bird Seed", approved by Wren, $58.00 refunded, drawn for dec7
inbox-conversation-phone: Nell Abara, Ami's reply sent from "Ami at Bird Seed", approved by Wren, $58.00 refunded, drawn for dec7 (390 px)
inbox: Nell Abara, "Take it from here", the draft set aside and an empty composer, drawn for dec7
inbox-conversation-phone: Nell Abara, "Take it from here", the draft set aside and an empty composer, drawn for dec7 (390 px)
inbox: Nell Abara, "The reply was not sent", the draft back with Try again, drawn for dec7
inbox-conversation-phone: Nell Abara, "The reply was not sent", the draft back with Try again, drawn for dec7 (390 px)
inbox: Nell Abara, a teammate approved the same draft first, "That can't be done now", drawn for dec7
inbox-conversation-phone: Nell Abara, a teammate approved the same draft first, "That can't be done now", drawn for dec7 (390 px)
inbox: Cedric Quennell, Ami 52% sure, "Needs you", no draft, Move offered, drawn for dec7
inbox-conversation-phone: Cedric Quennell, Ami 52% sure, "Needs you", no draft, Move offered, drawn for dec7 (390 px)
inbox: Nell Abara, the Snooze menu open (Later today, Tomorrow morning, Next Monday), drawn for dec7
context-menu-phone: Nell Abara, the Snooze sheet (Later today, Tomorrow morning, Next Monday), drawn for dec7 (390 px)
inbox: Billing, the Snoozed filter, one row "Snoozed until tomorrow, 9:00 AM", drawn for dec7
inbox-list-phone: Billing, the Snoozed filter, one row "Snoozed until tomorrow, 9:00 AM", drawn for dec7 (390 px)
inbox: Nell Abara, the Move menu open, listing the other pigeonholes, drawn for dec7
context-menu-phone: Nell Abara, the Move sheet, listing the other pigeonholes, drawn for dec7 (390 px)
inbox: Find, "charged" typed, Nell Abara's conversation found, drawn for dec7
inbox: Find, no match, "No matches", drawn for dec7
inbox: Kind words on the Needs you filter, nothing waiting, drawn for dec7
inbox-list-phone: Kind words on the Needs you filter, nothing waiting, drawn for dec7 (390 px)
inbox: Ami paused, Nell Abara's conversation with no draft, the composer still works, drawn for dec7
inbox-conversation-phone: Ami paused, Nell Abara's conversation with no draft, the composer still works, drawn for dec7 (390 px)
inbox: a done conversation, "Marked done" and Reopen, from the Done filter
inbox: a done conversation, "Marked done" and Reopen, from the Done filter (390 px)
page-menu-phone: the Pages sheet (390 px)
bottom-menu-phone: the Menu sheet (390 px)
find-phone: the Find sheet, empty (390 px)
find-phone: "charged" typed, the matches (390 px)
find-phone: no match, "No matches" (390 px)
inbox: Fledgling, 16 conversations left this month (drawn for billing)
inbox: Fledgling, 16 conversations left this month (drawn for billing) (390 px)
inbox: Fledgling, this month's 100 conversations used (drawn for billing)
inbox: the last payment didn't go through (drawn for billing)
inbox: the last payment didn't go through (drawn for billing) (390 px)
inbox: Kwame's view, the team over Fledgling's 2 seats (drawn for billing)
inbox: Kwame's view, the team over Fledgling's 2 seats (drawn for billing) (390 px)
inbox: the Flock trial ends in 3 days without a card, "Add a card", drawn for dec7
inbox-list-phone: the Flock trial ends in 3 days without a card, "Add a card", drawn for dec7 (390 px)
app-not-found: signed in, "That page isn't here" with Back to the inbox, drawn for dec7
app-not-found-phone: signed in, "That page isn't here" with Back to the inbox, drawn for dec7 (390 px)
app-error: "Something went wrong on our side", Refresh, drawn for dec7
app-error-phone: "Something went wrong on our side", Refresh, drawn for dec7 (390 px)
inbox-list-phone: Fledgling, this month's 100 conversations used (390 px, drawn for billing)
Skip to content
Pages
Back to Billing
I was charged twice this month
Billing
Sorted by Ami, 98% sure
Assigned to Wren
Done
Snooze
Move
Nell Abara at Fieldnote Studio
10:31 AM via Gmail
Hi, I just looked at our card statement and Bird Seed charged us twice on November 3rd. Same amount both times. Can you check and refund one of them? Thanks!
WHAT AMI CHECKED
Stripe
Two charges of $58.00 on Nov 3. The second is a retry of a payment that had already succeeded.
Notion
Refund policy page: duplicate charges are refunded in full, no approval needed under $200.
History
No earlier billing problems. Customer since March 2025.
Sent, and the refund is on its way
Undo (10)
Hi Nell, you're right, and I'm sorry about that. A payment retry on November 3rd charged your card a second time even though the first had gone through. I've refunded the duplicate $58.00, and it should reach your card in 3 to 5 business days. Nothing else on your account has changed.
NA
Nell Abara
Fieldnote Studio
nell.abara@fieldnote.example
Plan
Studio, 2 seats
Customer since
Mar 2025
Conversations
4
Last rating
Great
CONNECTED
Stripe customer
2 charges this month
Slack channel
#fieldnote-studio
EARLIER
How do I invite a teammate?
Answered by Ami, Oct 12
Dark mode, please
In a flock of 9, Sep 30
Find
conversations, messages, pages
Menu
```

**a Needs a human conversation (390 px)** (`handoff.html#handoff-conversation-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
handoff: /inbox/needs-a-human, the first conversation open
inbox-list-phone: /inbox/needs-a-human, the list alone (390 px)
handoff: a Needs a human conversation open
inbox-conversation-phone: a Needs a human conversation (390 px)
handoff: Write the reply pressed, an empty composer that sends as Wren, drawn for dec7
inbox-conversation-phone: Write the reply pressed, an empty composer that sends as Wren, drawn for dec7 (390 px)
handoff: Ask Ami for a starting point pressed, Ami's draft in the composer to edit, drawn for dec7
inbox-conversation-phone: Ask Ami for a starting point pressed, Ami's draft in the composer to edit, drawn for dec7 (390 px)
handoff: Ask Ami for a starting point while Ami is paused, the composer still works, drawn for dec7
inbox-conversation-phone: Ask Ami for a starting point while Ami is paused, the composer still works, drawn for dec7 (390 px)
handoff: Marisol looped in, shown under Who's on it, nobody emailed, drawn for dec7
inbox-conversation-phone: Marisol looped in, nobody emailed, drawn for dec7 (390 px)
handoff: after Wren replies, Sent by Wren, still in Needs a human until done, drawn for dec7
inbox-conversation-phone: after Wren replies, Sent by Wren, still in Needs a human until done, drawn for dec7 (390 px)
Skip to content
Pages
Back to Needs a human
Changing our renewal terms
Needs a human
Assigned to Wren
Promised a reply today
Done
Snooze
Move
Viktor Elmgren at Tidewater Partners
10:05 AM via Gmail
Hi, our renewal is coming up on December 1st. Before we sign again we'd like to talk about a two-year term, and whether the contract can include a clause about where our data is stored. Who should I speak to?
Ami
sent a holding reply
10:06 AM
Hi Viktor, thanks for raising this ahead of the renewal. Contract terms are handled personally by our team, so I've passed this to Wren with everything you've said. You'll hear from her today.
Why Ami stepped back
Handoff note for Wren
The rule
House rule: anything legal or about contracts goes to a human. Ami did not discuss terms or prices.
The facts
Studio plan, 12 seats, $348 a month. Renews December 1. Customer since January 2025, no open problems.
Worth knowing
Data storage clauses are part of the Agency plan. Marisol handled the last two-year deal in September.
Ask Ami for a starting point
Loop in Marisol
VE
Viktor Elmgren
Tidewater Partners
viktor.elmgren@tidewater.example
Plan
Studio, 12 seats
Renews
Dec 1
Customer since
Jan 2025
Conversations
9
WHO'S ON IT
Wren, owner
Marisol, suggested by Ami
EARLIER
Add three more seats
Answered by Ami, Oct 2
You saved my launch
Kind words, Aug 19
Write the reply
Find
conversations, messages, pages
Menu
```

### inbox-list-phone

*screen.* 



Root classes: `pg-shell`.

Built from: App shell.

**Fledgling, 16 conversations left this month (drawn for billing) (390 px)** (`answer.html#inbox-limit-near-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
inbox: /inbox/all, the first conversation open
inbox-list-phone: /inbox/all, the list alone, with the dock (390 px)
inbox: one pigeonhole's queue, /inbox/billing
inbox-list-phone: one pigeonhole's queue, /inbox/billing (390 px)
inbox: Nell Abara, "I was charged twice this month", what Ami checked and Ami's draft
inbox-conversation-phone: Nell Abara, "I was charged twice this month", what Ami checked and Ami's draft (390 px)
inbox: Nell Abara, "Sent, and the refund is on its way" with Undo (10), nothing sent yet, drawn for dec7
inbox-conversation-phone: Nell Abara, "Sent, and the refund is on its way" with Undo (10), nothing sent yet, drawn for dec7 (390 px)
inbox: Nell Abara, Ami's reply sent from "Ami at Bird Seed", approved by Wren, $58.00 refunded, drawn for dec7
inbox-conversation-phone: Nell Abara, Ami's reply sent from "Ami at Bird Seed", approved by Wren, $58.00 refunded, drawn for dec7 (390 px)
inbox: Nell Abara, "Take it from here", the draft set aside and an empty composer, drawn for dec7
inbox-conversation-phone: Nell Abara, "Take it from here", the draft set aside and an empty composer, drawn for dec7 (390 px)
inbox: Nell Abara, "The reply was not sent", the draft back with Try again, drawn for dec7
inbox-conversation-phone: Nell Abara, "The reply was not sent", the draft back with Try again, drawn for dec7 (390 px)
inbox: Nell Abara, a teammate approved the same draft first, "That can't be done now", drawn for dec7
inbox-conversation-phone: Nell Abara, a teammate approved the same draft first, "That can't be done now", drawn for dec7 (390 px)
inbox: Cedric Quennell, Ami 52% sure, "Needs you", no draft, Move offered, drawn for dec7
inbox-conversation-phone: Cedric Quennell, Ami 52% sure, "Needs you", no draft, Move offered, drawn for dec7 (390 px)
inbox: Nell Abara, the Snooze menu open (Later today, Tomorrow morning, Next Monday), drawn for dec7
context-menu-phone: Nell Abara, the Snooze sheet (Later today, Tomorrow morning, Next Monday), drawn for dec7 (390 px)
inbox: Billing, the Snoozed filter, one row "Snoozed until tomorrow, 9:00 AM", drawn for dec7
inbox-list-phone: Billing, the Snoozed filter, one row "Snoozed until tomorrow, 9:00 AM", drawn for dec7 (390 px)
inbox: Nell Abara, the Move menu open, listing the other pigeonholes, drawn for dec7
context-menu-phone: Nell Abara, the Move sheet, listing the other pigeonholes, drawn for dec7 (390 px)
inbox: Find, "charged" typed, Nell Abara's conversation found, drawn for dec7
inbox: Find, no match, "No matches", drawn for dec7
inbox: Kind words on the Needs you filter, nothing waiting, drawn for dec7
inbox-list-phone: Kind words on the Needs you filter, nothing waiting, drawn for dec7 (390 px)
inbox: Ami paused, Nell Abara's conversation with no draft, the composer still works, drawn for dec7
inbox-conversation-phone: Ami paused, Nell Abara's conversation with no draft, the composer still works, drawn for dec7 (390 px)
inbox: a done conversation, "Marked done" and Reopen, from the Done filter
inbox: a done conversation, "Marked done" and Reopen, from the Done filter (390 px)
page-menu-phone: the Pages sheet (390 px)
bottom-menu-phone: the Menu sheet (390 px)
find-phone: the Find sheet, empty (390 px)
find-phone: "charged" typed, the matches (390 px)
find-phone: no match, "No matches" (390 px)
inbox: Fledgling, 16 conversations left this month (drawn for billing)
inbox: Fledgling, 16 conversations left this month (drawn for billing) (390 px)
inbox: Fledgling, this month's 100 conversations used (drawn for billing)
inbox: the last payment didn't go through (drawn for billing)
inbox: the last payment didn't go through (drawn for billing) (390 px)
inbox: Kwame's view, the team over Fledgling's 2 seats (drawn for billing)
inbox: Kwame's view, the team over Fledgling's 2 seats (drawn for billing) (390 px)
inbox: the Flock trial ends in 3 days without a card, "Add a card", drawn for dec7
inbox-list-phone: the Flock trial ends in 3 days without a card, "Add a card", drawn for dec7 (390 px)
app-not-found: signed in, "That page isn't here" with Back to the inbox, drawn for dec7
app-not-found-phone: signed in, "That page isn't here" with Back to the inbox, drawn for dec7 (390 px)
app-error: "Something went wrong on our side", Refresh, drawn for dec7
app-error-phone: "Something went wrong on our side", Refresh, drawn for dec7 (390 px)
inbox-list-phone: Fledgling, this month's 100 conversations used (390 px, drawn for billing)
Skip to content
Pages
Inbox
61 open
16 conversations left this month. The count starts again on December 1. Try Flock free for 14 days
All
Needs you
Ami handled
Snoozed
Done
Oskar Oyelowo
10:36 AM
How do I invite a teammate?
Hi, how do I invite a teammate to our workspace?
Sent by Ami
Nell Abara
10:31 AM
I was charged twice this month
Hi, I just looked at our card statement and Bird Seed charged us twice on November 3rd. Same amount both times. Can you
Ami drafted
Cedric Quennell
10:20 AM
Different rates for weekends
We bill weekend work at a higher rate. Could the rate depend on the day?
Needs you
Bastien Gentile
10:16 AM
Remove a client
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Naomi Quiroga
10:14 AM
Add a second admin
Can another person manage billing for us?
Sent by Ami
Edda Bellweather
10:10 AM
Thanks to the whole team
Thanks to the whole team for the new invoice layout, our clients love it.
Sent by Ami
Viktor Elmgren
10:05 AM
Changing our renewal terms
Hi, our renewal is coming up on December 1st. Before we sign again we'd like to talk about a two-year term, and whether
Needs you
Ines Grimaldi
10:05 AM
Link time entries to calendar events
Can time entries be created from my calendar events?
Needs you
Chidi Kovalenko
10:02 AM
Reset my password
I forgot my password, how do I reset it?
Sent by Ami
Anders Koll
10:02 AM
Need an invoice with our VAT number
Could you add our VAT ID to the October invoice? We need it for our accountant, and the one we received does not show
Ami drafted
Hana Morikawa
9:47 AM
Switching from monthly to annual
We would like to move to annual billing. Can you tell us what the prorated amount would be for this month?
Needs you
Ines Okafor
9:40 AM
A budget alert on projects
I'd love an alert when a project reaches 80 percent of its budget.
Sent by Ami
Lior Sefton
9:40 AM
Logo paste ignored by the new editor
Cannot paste a logo into an invoice note, the new editor ignores it.
Ami drafted
Asha Ibarra
9:36 AM
Pause the timer
Is there a pause button on the timer?
Sent by Ami
Selma Valdez
9:31 AM
Track time from my phone
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Chidi Nakagawa
9:33 AM
Timesheets vanished after the sync
All of last week's timesheets are gone after the overnight sync. This is urgent, we invoice today.
Needs you
Fabio Strand
9:30 AM
Share a report with a client
How do I share a report with a client?
Sent by Ami
Naomi Rowntree
9:28 AM
Where are my exports?
I pressed Export but I cannot find the file. Where do my exports go?
Sent by Ami
Paola Benedetti
9:22 AM
Second time asking about data deletion
This is the second time I am asking about deleting our data, and nobody has answered me yet. Please write back today.
Needs you
Luz Yardley
9:20 AM
Great support
Just wanted to say your support has been wonderful.
Sent by Ami
Yusuf Rahal
9:15 AM
Receipt went to the wrong email
Our receipts still go to someone who left the company. Can you send them to our finance address instead?
Sent by Ami
Zane Yamamoto
9:05 AM
Image paste broken in the new editor
Image paste is broken in the new invoice editor.
Ami drafted
Alba Thackeray
8:55 AM
Zapier connection
Do you have a Zapier connection?
Sent by Ami
Ilse Okafor
8:52 AM
Merge two projects
We made two projects for the same client, can they be merged?
Sent by Ami
Anselm Radcliffe
8:48 AM
Set an hourly rate per project
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Saoirse Okafor
8:48 AM
Set a weekly hours reminder
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Vera Gentile
8:46 AM
Import entries from a spreadsheet
Can I import time entries from a spreadsheet?
Sent by Ami
Agnes Okonkwo
8:40 AM
Best timesheets I've used
This is the best timesheet tool I've used in ten years of freelancing.
Sent by Ami
Abel Tennant
8:35 AM
Archive a finished project
How do I archive a project that is finished?
Sent by Ami
Perrin Novak
8:15 AM
Screenshot paste does nothing in invoices
Pasting a screenshot into an invoice does nothing since the new editor.
Ami drafted
Ravi Kasprzak
8:10 AM
Per-client reports
Can you add a report that groups hours by client?
Sent by Ami
Clio Winslow
8:12 AM
Whole team locked out
Nobody on our team of 15 can sign in since 8 this morning. We have a client deadline today.
Needs you
Zora Faulkner
8:05 AM
Invoice PDF cuts off the last line
The last line item is cut off in the PDF of our latest invoice.
Needs you
Elodie Sandoval
8:00 AM
Thank you for the quick answer
Thank you for the quick answer yesterday, it fixed everything.
Sent by Ami
Calla Rowntree
7:57 AM
Edit a time entry
I logged hours on the wrong day, can I edit the entry?
Sent by Ami
Jarek Strand
7:51 AM
Send an invoice to a client
How do I send an invoice to one of my clients?
Sent by Ami
Cedric Yamamoto
7:30 AM
Recurring invoices
Is there a way to set up an invoice that repeats every month?
Sent by Ami
Eero Salazar
7:20 AM
Can't paste images into invoices
Can't paste images into invoices
Ami drafted
Hallie Grimaldi
7:15 AM
You saved my launch
You saved my launch. The invoice fix came exactly when we needed it, thank you!
Sent by Ami
Yara Rowntree
7:03 AM
Download all my invoices
How can I download every invoice from this year?
Sent by Ami
Bastien Fenwick
6:50 AM
Invoice reminders by text message
Could invoices send a reminder by text message as well as email?
Sent by Ami
Emre Dunmore
6:33 AM
Rename a project
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Pablo Kettering
6:19 AM
Change the invoice currency
Can invoices be in euros instead of dollars?
Sent by Ami
Otti Tennant
6:13 AM
Add a tax rate to invoices
Where can I add tax to my invoices?
Sent by Ami
Linnea Ibarra
6:05 AM
Do you integrate with Jira?
Do you integrate with Jira? We track all our work there.
Sent by Ami
Bryn Yardley
5:58 AM
Change my email
How do I change the email address on my account?
Sent by Ami
Camille Duret
Yesterday
Do you offer a nonprofit discount?
We are a small nonprofit and wondered whether there is a discount for organizations like ours.
Needs you
Cosima Grimaldi
Yesterday
Team timesheet approvals
Could a manager approve timesheets before they go on an invoice?
Sent by Ami
Sunniva Abernathy
Yesterday
Timer keeps running after I stop it
I pressed stop on the timer and it kept counting for another hour.
Needs you
Emeka Nwosu
Yesterday
Can you fill in our security questionnaire?
Our procurement team needs a completed security questionnaire before we can renew. Can you fill in the attached form?
Needs you
Show more
Find
conversations, messages, pages
Menu
```

**the last payment didn't go through (drawn for billing) (390 px)** (`answer.html#inbox-past-due-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
inbox: /inbox/all, the first conversation open
inbox-list-phone: /inbox/all, the list alone, with the dock (390 px)
inbox: one pigeonhole's queue, /inbox/billing
inbox-list-phone: one pigeonhole's queue, /inbox/billing (390 px)
inbox: Nell Abara, "I was charged twice this month", what Ami checked and Ami's draft
inbox-conversation-phone: Nell Abara, "I was charged twice this month", what Ami checked and Ami's draft (390 px)
inbox: Nell Abara, "Sent, and the refund is on its way" with Undo (10), nothing sent yet, drawn for dec7
inbox-conversation-phone: Nell Abara, "Sent, and the refund is on its way" with Undo (10), nothing sent yet, drawn for dec7 (390 px)
inbox: Nell Abara, Ami's reply sent from "Ami at Bird Seed", approved by Wren, $58.00 refunded, drawn for dec7
inbox-conversation-phone: Nell Abara, Ami's reply sent from "Ami at Bird Seed", approved by Wren, $58.00 refunded, drawn for dec7 (390 px)
inbox: Nell Abara, "Take it from here", the draft set aside and an empty composer, drawn for dec7
inbox-conversation-phone: Nell Abara, "Take it from here", the draft set aside and an empty composer, drawn for dec7 (390 px)
inbox: Nell Abara, "The reply was not sent", the draft back with Try again, drawn for dec7
inbox-conversation-phone: Nell Abara, "The reply was not sent", the draft back with Try again, drawn for dec7 (390 px)
inbox: Nell Abara, a teammate approved the same draft first, "That can't be done now", drawn for dec7
inbox-conversation-phone: Nell Abara, a teammate approved the same draft first, "That can't be done now", drawn for dec7 (390 px)
inbox: Cedric Quennell, Ami 52% sure, "Needs you", no draft, Move offered, drawn for dec7
inbox-conversation-phone: Cedric Quennell, Ami 52% sure, "Needs you", no draft, Move offered, drawn for dec7 (390 px)
inbox: Nell Abara, the Snooze menu open (Later today, Tomorrow morning, Next Monday), drawn for dec7
context-menu-phone: Nell Abara, the Snooze sheet (Later today, Tomorrow morning, Next Monday), drawn for dec7 (390 px)
inbox: Billing, the Snoozed filter, one row "Snoozed until tomorrow, 9:00 AM", drawn for dec7
inbox-list-phone: Billing, the Snoozed filter, one row "Snoozed until tomorrow, 9:00 AM", drawn for dec7 (390 px)
inbox: Nell Abara, the Move menu open, listing the other pigeonholes, drawn for dec7
context-menu-phone: Nell Abara, the Move sheet, listing the other pigeonholes, drawn for dec7 (390 px)
inbox: Find, "charged" typed, Nell Abara's conversation found, drawn for dec7
inbox: Find, no match, "No matches", drawn for dec7
inbox: Kind words on the Needs you filter, nothing waiting, drawn for dec7
inbox-list-phone: Kind words on the Needs you filter, nothing waiting, drawn for dec7 (390 px)
inbox: Ami paused, Nell Abara's conversation with no draft, the composer still works, drawn for dec7
inbox-conversation-phone: Ami paused, Nell Abara's conversation with no draft, the composer still works, drawn for dec7 (390 px)
inbox: a done conversation, "Marked done" and Reopen, from the Done filter
inbox: a done conversation, "Marked done" and Reopen, from the Done filter (390 px)
page-menu-phone: the Pages sheet (390 px)
bottom-menu-phone: the Menu sheet (390 px)
find-phone: the Find sheet, empty (390 px)
find-phone: "charged" typed, the matches (390 px)
find-phone: no match, "No matches" (390 px)
inbox: Fledgling, 16 conversations left this month (drawn for billing)
inbox: Fledgling, 16 conversations left this month (drawn for billing) (390 px)
inbox: Fledgling, this month's 100 conversations used (drawn for billing)
inbox: the last payment didn't go through (drawn for billing)
inbox: the last payment didn't go through (drawn for billing) (390 px)
inbox: Kwame's view, the team over Fledgling's 2 seats (drawn for billing)
inbox: Kwame's view, the team over Fledgling's 2 seats (drawn for billing) (390 px)
inbox: the Flock trial ends in 3 days without a card, "Add a card", drawn for dec7
inbox-list-phone: the Flock trial ends in 3 days without a card, "Add a card", drawn for dec7 (390 px)
app-not-found: signed in, "That page isn't here" with Back to the inbox, drawn for dec7
app-not-found-phone: signed in, "That page isn't here" with Back to the inbox, drawn for dec7 (390 px)
app-error: "Something went wrong on our side", Refresh, drawn for dec7
app-error-phone: "Something went wrong on our side", Refresh, drawn for dec7 (390 px)
inbox-list-phone: Fledgling, this month's 100 conversations used (390 px, drawn for billing)
Skip to content
Pages
Inbox
61 open
Your last payment didn't go through. Update the card by December 2 to keep Flock. Update card
All
Needs you
Ami handled
Snoozed
Done
Oskar Oyelowo
10:36 AM
How do I invite a teammate?
Hi, how do I invite a teammate to our workspace?
Sent by Ami
Nell Abara
10:31 AM
I was charged twice this month
Hi, I just looked at our card statement and Bird Seed charged us twice on November 3rd. Same amount both times. Can you
Ami drafted
Cedric Quennell
10:20 AM
Different rates for weekends
We bill weekend work at a higher rate. Could the rate depend on the day?
Needs you
Bastien Gentile
10:16 AM
Remove a client
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Naomi Quiroga
10:14 AM
Add a second admin
Can another person manage billing for us?
Sent by Ami
Edda Bellweather
10:10 AM
Thanks to the whole team
Thanks to the whole team for the new invoice layout, our clients love it.
Sent by Ami
Viktor Elmgren
10:05 AM
Changing our renewal terms
Hi, our renewal is coming up on December 1st. Before we sign again we'd like to talk about a two-year term, and whether
Needs you
Ines Grimaldi
10:05 AM
Link time entries to calendar events
Can time entries be created from my calendar events?
Needs you
Chidi Kovalenko
10:02 AM
Reset my password
I forgot my password, how do I reset it?
Sent by Ami
Anders Koll
10:02 AM
Need an invoice with our VAT number
Could you add our VAT ID to the October invoice? We need it for our accountant, and the one we received does not show
Ami drafted
Hana Morikawa
9:47 AM
Switching from monthly to annual
We would like to move to annual billing. Can you tell us what the prorated amount would be for this month?
Needs you
Ines Okafor
9:40 AM
A budget alert on projects
I'd love an alert when a project reaches 80 percent of its budget.
Sent by Ami
Lior Sefton
9:40 AM
Logo paste ignored by the new editor
Cannot paste a logo into an invoice note, the new editor ignores it.
Ami drafted
Asha Ibarra
9:36 AM
Pause the timer
Is there a pause button on the timer?
Sent by Ami
Selma Valdez
9:31 AM
Track time from my phone
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Chidi Nakagawa
9:33 AM
Timesheets vanished after the sync
All of last week's timesheets are gone after the overnight sync. This is urgent, we invoice today.
Needs you
Fabio Strand
9:30 AM
Share a report with a client
How do I share a report with a client?
Sent by Ami
Naomi Rowntree
9:28 AM
Where are my exports?
I pressed Export but I cannot find the file. Where do my exports go?
Sent by Ami
Paola Benedetti
9:22 AM
Second time asking about data deletion
This is the second time I am asking about deleting our data, and nobody has answered me yet. Please write back today.
Needs you
Luz Yardley
9:20 AM
Great support
Just wanted to say your support has been wonderful.
Sent by Ami
Yusuf Rahal
9:15 AM
Receipt went to the wrong email
Our receipts still go to someone who left the company. Can you send them to our finance address instead?
Sent by Ami
Zane Yamamoto
9:05 AM
Image paste broken in the new editor
Image paste is broken in the new invoice editor.
Ami drafted
Alba Thackeray
8:55 AM
Zapier connection
Do you have a Zapier connection?
Sent by Ami
Ilse Okafor
8:52 AM
Merge two projects
We made two projects for the same client, can they be merged?
Sent by Ami
Anselm Radcliffe
8:48 AM
Set an hourly rate per project
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Saoirse Okafor
8:48 AM
Set a weekly hours reminder
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Vera Gentile
8:46 AM
Import entries from a spreadsheet
Can I import time entries from a spreadsheet?
Sent by Ami
Agnes Okonkwo
8:40 AM
Best timesheets I've used
This is the best timesheet tool I've used in ten years of freelancing.
Sent by Ami
Abel Tennant
8:35 AM
Archive a finished project
How do I archive a project that is finished?
Sent by Ami
Perrin Novak
8:15 AM
Screenshot paste does nothing in invoices
Pasting a screenshot into an invoice does nothing since the new editor.
Ami drafted
Ravi Kasprzak
8:10 AM
Per-client reports
Can you add a report that groups hours by client?
Sent by Ami
Clio Winslow
8:12 AM
Whole team locked out
Nobody on our team of 15 can sign in since 8 this morning. We have a client deadline today.
Needs you
Zora Faulkner
8:05 AM
Invoice PDF cuts off the last line
The last line item is cut off in the PDF of our latest invoice.
Needs you
Elodie Sandoval
8:00 AM
Thank you for the quick answer
Thank you for the quick answer yesterday, it fixed everything.
Sent by Ami
Calla Rowntree
7:57 AM
Edit a time entry
I logged hours on the wrong day, can I edit the entry?
Sent by Ami
Jarek Strand
7:51 AM
Send an invoice to a client
How do I send an invoice to one of my clients?
Sent by Ami
Cedric Yamamoto
7:30 AM
Recurring invoices
Is there a way to set up an invoice that repeats every month?
Sent by Ami
Eero Salazar
7:20 AM
Can't paste images into invoices
Can't paste images into invoices
Ami drafted
Hallie Grimaldi
7:15 AM
You saved my launch
You saved my launch. The invoice fix came exactly when we needed it, thank you!
Sent by Ami
Yara Rowntree
7:03 AM
Download all my invoices
How can I download every invoice from this year?
Sent by Ami
Bastien Fenwick
6:50 AM
Invoice reminders by text message
Could invoices send a reminder by text message as well as email?
Sent by Ami
Emre Dunmore
6:33 AM
Rename a project
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Pablo Kettering
6:19 AM
Change the invoice currency
Can invoices be in euros instead of dollars?
Sent by Ami
Otti Tennant
6:13 AM
Add a tax rate to invoices
Where can I add tax to my invoices?
Sent by Ami
Linnea Ibarra
6:05 AM
Do you integrate with Jira?
Do you integrate with Jira? We track all our work there.
Sent by Ami
Bryn Yardley
5:58 AM
Change my email
How do I change the email address on my account?
Sent by Ami
Camille Duret
Yesterday
Do you offer a nonprofit discount?
We are a small nonprofit and wondered whether there is a discount for organizations like ours.
Needs you
Cosima Grimaldi
Yesterday
Team timesheet approvals
Could a manager approve timesheets before they go on an invoice?
Sent by Ami
Sunniva Abernathy
Yesterday
Timer keeps running after I stop it
I pressed stop on the timer and it kept counting for another hour.
Needs you
Emeka Nwosu
Yesterday
Can you fill in our security questionnaire?
Our procurement team needs a completed security questionnaire before we can renew. Can you fill in the attached form?
Needs you
Show more
Find
conversations, messages, pages
Menu
```

**the inbox right after onboarding (390 px)** (`first-run.html#inbox-after-onboarding-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
sign-in: /sign-in, signed out
sign-in: /sign-in, signed out (390 px)
sign-in-sent: "Check your email" after Send link
sign-in-sent: "Check your email" after Send link (390 px)
sign-in-expired: a link that cannot be used (/sign-in#token=…)
sign-in-expired: a link that cannot be used (/sign-in#token=…) (390 px)
onboarding-address: step 1, "Your inbox", nothing entered
onboarding-address: step 1, "Your inbox", nothing entered (390 px)
onboarding-address: Gmail connected, the past mail and the history choice
onboarding-address: Gmail connected, the past mail and the history choice (390 px)
onboarding-pigeonholes: step 2 with the seed's read
onboarding-pigeonholes: step 2 with the seed's read (390 px)
onboarding-pigeonholes: step 2 after the Gmail trip, the fake inbox read
onboarding-pigeonholes: step 2 after the Gmail trip, the fake inbox read (390 px)
onboarding-connectors: step 3, 0 of 3 connected
onboarding-connectors: step 3, 0 of 3 connected (390 px)
onboarding-autonomy: step 4, "The leash"
onboarding-autonomy: step 4, "The leash" (390 px)
onboarding-done: "All set", "Ami is in the air."
onboarding-done: "All set", "Ami is in the air." (390 px)
inbox: the inbox right after onboarding
inbox: the inbox right after onboarding (390 px)
Skip to content
Pages
Inbox
61 open
All
Needs you
Ami handled
Snoozed
Done
Oskar Oyelowo
10:36 AM
How do I invite a teammate?
Hi, how do I invite a teammate to our workspace?
Sent by Ami
Nell Abara
10:31 AM
I was charged twice this month
Hi, I just looked at our card statement and Bird Seed charged us twice on November 3rd. Same amount both times. Can you
Ami drafted
Cedric Quennell
10:20 AM
Different rates for weekends
We bill weekend work at a higher rate. Could the rate depend on the day?
Needs you
Bastien Gentile
10:16 AM
Remove a client
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Naomi Quiroga
10:14 AM
Add a second admin
Can another person manage billing for us?
Sent by Ami
Edda Bellweather
10:10 AM
Thanks to the whole team
Thanks to the whole team for the new invoice layout, our clients love it.
Sent by Ami
Viktor Elmgren
10:05 AM
Changing our renewal terms
Hi, our renewal is coming up on December 1st. Before we sign again we'd like to talk about a two-year term, and whether
Needs you
Ines Grimaldi
10:05 AM
Link time entries to calendar events
Can time entries be created from my calendar events?
Needs you
Chidi Kovalenko
10:02 AM
Reset my password
I forgot my password, how do I reset it?
Sent by Ami
Anders Koll
10:02 AM
Need an invoice with our VAT number
Could you add our VAT ID to the October invoice? We need it for our accountant, and the one we received does not show
Ami drafted
Hana Morikawa
9:47 AM
Switching from monthly to annual
We would like to move to annual billing. Can you tell us what the prorated amount would be for this month?
Needs you
Ines Okafor
9:40 AM
A budget alert on projects
I'd love an alert when a project reaches 80 percent of its budget.
Sent by Ami
Lior Sefton
9:40 AM
Logo paste ignored by the new editor
Cannot paste a logo into an invoice note, the new editor ignores it.
Ami drafted
Asha Ibarra
9:36 AM
Pause the timer
Is there a pause button on the timer?
Sent by Ami
Selma Valdez
9:31 AM
Track time from my phone
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Chidi Nakagawa
9:33 AM
Timesheets vanished after the sync
All of last week's timesheets are gone after the overnight sync. This is urgent, we invoice today.
Needs you
Fabio Strand
9:30 AM
Share a report with a client
How do I share a report with a client?
Sent by Ami
Naomi Rowntree
9:28 AM
Where are my exports?
I pressed Export but I cannot find the file. Where do my exports go?
Sent by Ami
Paola Benedetti
9:22 AM
Second time asking about data deletion
This is the second time I am asking about deleting our data, and nobody has answered me yet. Please write back today.
Needs you
Luz Yardley
9:20 AM
Great support
Just wanted to say your support has been wonderful.
Sent by Ami
Yusuf Rahal
9:15 AM
Receipt went to the wrong email
Our receipts still go to someone who left the company. Can you send them to our finance address instead?
Sent by Ami
Zane Yamamoto
9:05 AM
Image paste broken in the new editor
Image paste is broken in the new invoice editor.
Ami drafted
Alba Thackeray
8:55 AM
Zapier connection
Do you have a Zapier connection?
Sent by Ami
Ilse Okafor
8:52 AM
Merge two projects
We made two projects for the same client, can they be merged?
Sent by Ami
Anselm Radcliffe
8:48 AM
Set an hourly rate per project
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Saoirse Okafor
8:48 AM
Set a weekly hours reminder
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Vera Gentile
8:46 AM
Import entries from a spreadsheet
Can I import time entries from a spreadsheet?
Sent by Ami
Agnes Okonkwo
8:40 AM
Best timesheets I've used
This is the best timesheet tool I've used in ten years of freelancing.
Sent by Ami
Abel Tennant
8:35 AM
Archive a finished project
How do I archive a project that is finished?
Sent by Ami
Perrin Novak
8:15 AM
Screenshot paste does nothing in invoices
Pasting a screenshot into an invoice does nothing since the new editor.
Ami drafted
Ravi Kasprzak
8:10 AM
Per-client reports
Can you add a report that groups hours by client?
Sent by Ami
Clio Winslow
8:12 AM
Whole team locked out
Nobody on our team of 15 can sign in since 8 this morning. We have a client deadline today.
Needs you
Zora Faulkner
8:05 AM
Invoice PDF cuts off the last line
The last line item is cut off in the PDF of our latest invoice.
Needs you
Elodie Sandoval
8:00 AM
Thank you for the quick answer
Thank you for the quick answer yesterday, it fixed everything.
Sent by Ami
Calla Rowntree
7:57 AM
Edit a time entry
I logged hours on the wrong day, can I edit the entry?
Sent by Ami
Jarek Strand
7:51 AM
Send an invoice to a client
How do I send an invoice to one of my clients?
Sent by Ami
Cedric Yamamoto
7:30 AM
Recurring invoices
Is there a way to set up an invoice that repeats every month?
Sent by Ami
Eero Salazar
7:20 AM
Can't paste images into invoices
Can't paste images into invoices
Ami drafted
Hallie Grimaldi
7:15 AM
You saved my launch
You saved my launch. The invoice fix came exactly when we needed it, thank you!
Sent by Ami
Yara Rowntree
7:03 AM
Download all my invoices
How can I download every invoice from this year?
Sent by Ami
Bastien Fenwick
6:50 AM
Invoice reminders by text message
Could invoices send a reminder by text message as well as email?
Sent by Ami
Emre Dunmore
6:33 AM
Rename a project
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Pablo Kettering
6:19 AM
Change the invoice currency
Can invoices be in euros instead of dollars?
Sent by Ami
Otti Tennant
6:13 AM
Add a tax rate to invoices
Where can I add tax to my invoices?
Sent by Ami
Linnea Ibarra
6:05 AM
Do you integrate with Jira?
Do you integrate with Jira? We track all our work there.
Sent by Ami
Bryn Yardley
5:58 AM
Change my email
How do I change the email address on my account?
Sent by Ami
Camille Duret
Yesterday
Do you offer a nonprofit discount?
We are a small nonprofit and wondered whether there is a discount for organizations like ours.
Needs you
Cosima Grimaldi
Yesterday
Team timesheet approvals
Could a manager approve timesheets before they go on an invoice?
Sent by Ami
Sunniva Abernathy
Yesterday
Timer keeps running after I stop it
I pressed stop on the timer and it kept counting for another hour.
Needs you
Emeka Nwosu
Yesterday
Can you fill in our security questionnaire?
Our procurement team needs a completed security questionnaire before we can renew. Can you fill in the attached form?
Needs you
Show more
Find
conversations, messages, pages
Menu
```

**/inbox/needs-a-human, the list alone (390 px)** (`handoff.html#handoff-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
handoff: /inbox/needs-a-human, the first conversation open
inbox-list-phone: /inbox/needs-a-human, the list alone (390 px)
handoff: a Needs a human conversation open
inbox-conversation-phone: a Needs a human conversation (390 px)
handoff: Write the reply pressed, an empty composer that sends as Wren, drawn for dec7
inbox-conversation-phone: Write the reply pressed, an empty composer that sends as Wren, drawn for dec7 (390 px)
handoff: Ask Ami for a starting point pressed, Ami's draft in the composer to edit, drawn for dec7
inbox-conversation-phone: Ask Ami for a starting point pressed, Ami's draft in the composer to edit, drawn for dec7 (390 px)
handoff: Ask Ami for a starting point while Ami is paused, the composer still works, drawn for dec7
inbox-conversation-phone: Ask Ami for a starting point while Ami is paused, the composer still works, drawn for dec7 (390 px)
handoff: Marisol looped in, shown under Who's on it, nobody emailed, drawn for dec7
inbox-conversation-phone: Marisol looped in, nobody emailed, drawn for dec7 (390 px)
handoff: after Wren replies, Sent by Wren, still in Needs a human until done, drawn for dec7
inbox-conversation-phone: after Wren replies, Sent by Wren, still in Needs a human until done, drawn for dec7 (390 px)
Skip to content
Pages
Needs a human
3 open
Ami stepped back from these, and says why.
Viktor Elmgren
10:05 AM
Changing our renewal terms
Hi, our renewal is coming up on December 1st. Before we sign again we'd like to talk about a two-year term, and whether
Contract question
Paola Benedetti
9:22 AM
Second time asking about data deletion
This is the second time I am asking about deleting our data, and nobody has answered me yet. Please write back today.
Upset twice
Emeka Nwosu
Yesterday
Can you fill in our security questionnaire?
Our procurement team needs a completed security questionnaire before we can renew. Can you fill in the attached form?
Legal and security
Find
conversations, messages, pages
Menu
```

### page-menu-phone

*screen.* 



Root classes: `pg-shell`.

Built from: App shell.

**the Pages sheet (390 px)** (`answer.html#page-menu-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
inbox: /inbox/all, the first conversation open
inbox-list-phone: /inbox/all, the list alone, with the dock (390 px)
inbox: one pigeonhole's queue, /inbox/billing
inbox-list-phone: one pigeonhole's queue, /inbox/billing (390 px)
inbox: Nell Abara, "I was charged twice this month", what Ami checked and Ami's draft
inbox-conversation-phone: Nell Abara, "I was charged twice this month", what Ami checked and Ami's draft (390 px)
inbox: Nell Abara, "Sent, and the refund is on its way" with Undo (10), nothing sent yet, drawn for dec7
inbox-conversation-phone: Nell Abara, "Sent, and the refund is on its way" with Undo (10), nothing sent yet, drawn for dec7 (390 px)
inbox: Nell Abara, Ami's reply sent from "Ami at Bird Seed", approved by Wren, $58.00 refunded, drawn for dec7
inbox-conversation-phone: Nell Abara, Ami's reply sent from "Ami at Bird Seed", approved by Wren, $58.00 refunded, drawn for dec7 (390 px)
inbox: Nell Abara, "Take it from here", the draft set aside and an empty composer, drawn for dec7
inbox-conversation-phone: Nell Abara, "Take it from here", the draft set aside and an empty composer, drawn for dec7 (390 px)
inbox: Nell Abara, "The reply was not sent", the draft back with Try again, drawn for dec7
inbox-conversation-phone: Nell Abara, "The reply was not sent", the draft back with Try again, drawn for dec7 (390 px)
inbox: Nell Abara, a teammate approved the same draft first, "That can't be done now", drawn for dec7
inbox-conversation-phone: Nell Abara, a teammate approved the same draft first, "That can't be done now", drawn for dec7 (390 px)
inbox: Cedric Quennell, Ami 52% sure, "Needs you", no draft, Move offered, drawn for dec7
inbox-conversation-phone: Cedric Quennell, Ami 52% sure, "Needs you", no draft, Move offered, drawn for dec7 (390 px)
inbox: Nell Abara, the Snooze menu open (Later today, Tomorrow morning, Next Monday), drawn for dec7
context-menu-phone: Nell Abara, the Snooze sheet (Later today, Tomorrow morning, Next Monday), drawn for dec7 (390 px)
inbox: Billing, the Snoozed filter, one row "Snoozed until tomorrow, 9:00 AM", drawn for dec7
inbox-list-phone: Billing, the Snoozed filter, one row "Snoozed until tomorrow, 9:00 AM", drawn for dec7 (390 px)
inbox: Nell Abara, the Move menu open, listing the other pigeonholes, drawn for dec7
context-menu-phone: Nell Abara, the Move sheet, listing the other pigeonholes, drawn for dec7 (390 px)
inbox: Find, "charged" typed, Nell Abara's conversation found, drawn for dec7
inbox: Find, no match, "No matches", drawn for dec7
inbox: Kind words on the Needs you filter, nothing waiting, drawn for dec7
inbox-list-phone: Kind words on the Needs you filter, nothing waiting, drawn for dec7 (390 px)
inbox: Ami paused, Nell Abara's conversation with no draft, the composer still works, drawn for dec7
inbox-conversation-phone: Ami paused, Nell Abara's conversation with no draft, the composer still works, drawn for dec7 (390 px)
inbox: a done conversation, "Marked done" and Reopen, from the Done filter
inbox: a done conversation, "Marked done" and Reopen, from the Done filter (390 px)
page-menu-phone: the Pages sheet (390 px)
bottom-menu-phone: the Menu sheet (390 px)
find-phone: the Find sheet, empty (390 px)
find-phone: "charged" typed, the matches (390 px)
find-phone: no match, "No matches" (390 px)
inbox: Fledgling, 16 conversations left this month (drawn for billing)
inbox: Fledgling, 16 conversations left this month (drawn for billing) (390 px)
inbox: Fledgling, this month's 100 conversations used (drawn for billing)
inbox: the last payment didn't go through (drawn for billing)
inbox: the last payment didn't go through (drawn for billing) (390 px)
inbox: Kwame's view, the team over Fledgling's 2 seats (drawn for billing)
inbox: Kwame's view, the team over Fledgling's 2 seats (drawn for billing) (390 px)
inbox: the Flock trial ends in 3 days without a card, "Add a card", drawn for dec7
inbox-list-phone: the Flock trial ends in 3 days without a card, "Add a card", drawn for dec7 (390 px)
app-not-found: signed in, "That page isn't here" with Back to the inbox, drawn for dec7
app-not-found-phone: signed in, "That page isn't here" with Back to the inbox, drawn for dec7 (390 px)
app-error: "Something went wrong on our side", Refresh, drawn for dec7
app-error-phone: "Something went wrong on our side", Refresh, drawn for dec7 (390 px)
inbox-list-phone: Fledgling, this month's 100 conversations used (390 px, drawn for billing)
Skip to content
Pages
Inbox
61 open
All
Needs you
Ami handled
Snoozed
Done
Oskar Oyelowo
10:36 AM
How do I invite a teammate?
Hi, how do I invite a teammate to our workspace?
Sent by Ami
Nell Abara
10:31 AM
I was charged twice this month
Hi, I just looked at our card statement and Bird Seed charged us twice on November 3rd. Same amount both times. Can you
Ami drafted
Cedric Quennell
10:20 AM
Different rates for weekends
We bill weekend work at a higher rate. Could the rate depend on the day?
Needs you
Bastien Gentile
10:16 AM
Remove a client
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Naomi Quiroga
10:14 AM
Add a second admin
Can another person manage billing for us?
Sent by Ami
Edda Bellweather
10:10 AM
Thanks to the whole team
Thanks to the whole team for the new invoice layout, our clients love it.
Sent by Ami
Viktor Elmgren
10:05 AM
Changing our renewal terms
Hi, our renewal is coming up on December 1st. Before we sign again we'd like to talk about a two-year term, and whether
Needs you
Ines Grimaldi
10:05 AM
Link time entries to calendar events
Can time entries be created from my calendar events?
Needs you
Chidi Kovalenko
10:02 AM
Reset my password
I forgot my password, how do I reset it?
Sent by Ami
Anders Koll
10:02 AM
Need an invoice with our VAT number
Could you add our VAT ID to the October invoice? We need it for our accountant, and the one we received does not show
Ami drafted
Hana Morikawa
9:47 AM
Switching from monthly to annual
We would like to move to annual billing. Can you tell us what the prorated amount would be for this month?
Needs you
Ines Okafor
9:40 AM
A budget alert on projects
I'd love an alert when a project reaches 80 percent of its budget.
Sent by Ami
Lior Sefton
9:40 AM
Logo paste ignored by the new editor
Cannot paste a logo into an invoice note, the new editor ignores it.
Ami drafted
Asha Ibarra
9:36 AM
Pause the timer
Is there a pause button on the timer?
Sent by Ami
Selma Valdez
9:31 AM
Track time from my phone
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Chidi Nakagawa
9:33 AM
Timesheets vanished after the sync
All of last week's timesheets are gone after the overnight sync. This is urgent, we invoice today.
Needs you
Fabio Strand
9:30 AM
Share a report with a client
How do I share a report with a client?
Sent by Ami
Naomi Rowntree
9:28 AM
Where are my exports?
I pressed Export but I cannot find the file. Where do my exports go?
Sent by Ami
Paola Benedetti
9:22 AM
Second time asking about data deletion
This is the second time I am asking about deleting our data, and nobody has answered me yet. Please write back today.
Needs you
Luz Yardley
9:20 AM
Great support
Just wanted to say your support has been wonderful.
Sent by Ami
Yusuf Rahal
9:15 AM
Receipt went to the wrong email
Our receipts still go to someone who left the company. Can you send them to our finance address instead?
Sent by Ami
Zane Yamamoto
9:05 AM
Image paste broken in the new editor
Image paste is broken in the new invoice editor.
Ami drafted
Alba Thackeray
8:55 AM
Zapier connection
Do you have a Zapier connection?
Sent by Ami
Ilse Okafor
8:52 AM
Merge two projects
We made two projects for the same client, can they be merged?
Sent by Ami
Anselm Radcliffe
8:48 AM
Set an hourly rate per project
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Saoirse Okafor
8:48 AM
Set a weekly hours reminder
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Vera Gentile
8:46 AM
Import entries from a spreadsheet
Can I import time entries from a spreadsheet?
Sent by Ami
Agnes Okonkwo
8:40 AM
Best timesheets I've used
This is the best timesheet tool I've used in ten years of freelancing.
Sent by Ami
Abel Tennant
8:35 AM
Archive a finished project
How do I archive a project that is finished?
Sent by Ami
Perrin Novak
8:15 AM
Screenshot paste does nothing in invoices
Pasting a screenshot into an invoice does nothing since the new editor.
Ami drafted
Ravi Kasprzak
8:10 AM
Per-client reports
Can you add a report that groups hours by client?
Sent by Ami
Clio Winslow
8:12 AM
Whole team locked out
Nobody on our team of 15 can sign in since 8 this morning. We have a client deadline today.
Needs you
Zora Faulkner
8:05 AM
Invoice PDF cuts off the last line
The last line item is cut off in the PDF of our latest invoice.
Needs you
Elodie Sandoval
8:00 AM
Thank you for the quick answer
Thank you for the quick answer yesterday, it fixed everything.
Sent by Ami
Calla Rowntree
7:57 AM
Edit a time entry
I logged hours on the wrong day, can I edit the entry?
Sent by Ami
Jarek Strand
7:51 AM
Send an invoice to a client
How do I send an invoice to one of my clients?
Sent by Ami
Cedric Yamamoto
7:30 AM
Recurring invoices
Is there a way to set up an invoice that repeats every month?
Sent by Ami
Eero Salazar
7:20 AM
Can't paste images into invoices
Can't paste images into invoices
Ami drafted
Hallie Grimaldi
7:15 AM
You saved my launch
You saved my launch. The invoice fix came exactly when we needed it, thank you!
Sent by Ami
Yara Rowntree
7:03 AM
Download all my invoices
How can I download every invoice from this year?
Sent by Ami
Bastien Fenwick
6:50 AM
Invoice reminders by text message
Could invoices send a reminder by text message as well as email?
Sent by Ami
Emre Dunmore
6:33 AM
Rename a project
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Pablo Kettering
6:19 AM
Change the invoice currency
Can invoices be in euros instead of dollars?
Sent by Ami
Otti Tennant
6:13 AM
Add a tax rate to invoices
Where can I add tax to my invoices?
Sent by Ami
Linnea Ibarra
6:05 AM
Do you integrate with Jira?
Do you integrate with Jira? We track all our work there.
Sent by Ami
Bryn Yardley
5:58 AM
Change my email
How do I change the email address on my account?
Sent by Ami
Camille Duret
Yesterday
Do you offer a nonprofit discount?
We are a small nonprofit and wondered whether there is a discount for organizations like ours.
Needs you
Cosima Grimaldi
Yesterday
Team timesheet approvals
Could a manager approve timesheets before they go on an invoice?
Sent by Ami
Sunniva Abernathy
Yesterday
Timer keeps running after I stop it
I pressed stop on the timer and it kept counting for another hour.
Needs you
Emeka Nwosu
Yesterday
Can you fill in our security questionnaire?
Our procurement team needs a completed security questionnaire before we can renew. Can you fill in the attached form?
Needs you
Show more
Find
conversations, messages, pages
Menu
Pages
VIEWS
Inbox
61
Flocks
3
Ami
6 drafts
Connectors
6 of 6
PIGEONHOLES
Bug
12
Billing
7
How-to
23
Feature request
9
Urgent
2
Needs a human
3
Kind words
5
Shooed
64
Edit pigeonholes
```

**the Pages sheet (390 px)** (`answer.html#page-menu-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
inbox: /inbox/all, the first conversation open
inbox-list-phone: /inbox/all, the list alone, with the dock (390 px)
inbox: one pigeonhole's queue, /inbox/billing
inbox-list-phone: one pigeonhole's queue, /inbox/billing (390 px)
inbox: Nell Abara, "I was charged twice this month", what Ami checked and Ami's draft
inbox-conversation-phone: Nell Abara, "I was charged twice this month", what Ami checked and Ami's draft (390 px)
inbox: Nell Abara, "Sent, and the refund is on its way" with Undo (10), nothing sent yet, drawn for dec7
inbox-conversation-phone: Nell Abara, "Sent, and the refund is on its way" with Undo (10), nothing sent yet, drawn for dec7 (390 px)
inbox: Nell Abara, Ami's reply sent from "Ami at Bird Seed", approved by Wren, $58.00 refunded, drawn for dec7
inbox-conversation-phone: Nell Abara, Ami's reply sent from "Ami at Bird Seed", approved by Wren, $58.00 refunded, drawn for dec7 (390 px)
inbox: Nell Abara, "Take it from here", the draft set aside and an empty composer, drawn for dec7
inbox-conversation-phone: Nell Abara, "Take it from here", the draft set aside and an empty composer, drawn for dec7 (390 px)
inbox: Nell Abara, "The reply was not sent", the draft back with Try again, drawn for dec7
inbox-conversation-phone: Nell Abara, "The reply was not sent", the draft back with Try again, drawn for dec7 (390 px)
inbox: Nell Abara, a teammate approved the same draft first, "That can't be done now", drawn for dec7
inbox-conversation-phone: Nell Abara, a teammate approved the same draft first, "That can't be done now", drawn for dec7 (390 px)
inbox: Cedric Quennell, Ami 52% sure, "Needs you", no draft, Move offered, drawn for dec7
inbox-conversation-phone: Cedric Quennell, Ami 52% sure, "Needs you", no draft, Move offered, drawn for dec7 (390 px)
inbox: Nell Abara, the Snooze menu open (Later today, Tomorrow morning, Next Monday), drawn for dec7
context-menu-phone: Nell Abara, the Snooze sheet (Later today, Tomorrow morning, Next Monday), drawn for dec7 (390 px)
inbox: Billing, the Snoozed filter, one row "Snoozed until tomorrow, 9:00 AM", drawn for dec7
inbox-list-phone: Billing, the Snoozed filter, one row "Snoozed until tomorrow, 9:00 AM", drawn for dec7 (390 px)
inbox: Nell Abara, the Move menu open, listing the other pigeonholes, drawn for dec7
context-menu-phone: Nell Abara, the Move sheet, listing the other pigeonholes, drawn for dec7 (390 px)
inbox: Find, "charged" typed, Nell Abara's conversation found, drawn for dec7
inbox: Find, no match, "No matches", drawn for dec7
inbox: Kind words on the Needs you filter, nothing waiting, drawn for dec7
inbox-list-phone: Kind words on the Needs you filter, nothing waiting, drawn for dec7 (390 px)
inbox: Ami paused, Nell Abara's conversation with no draft, the composer still works, drawn for dec7
inbox-conversation-phone: Ami paused, Nell Abara's conversation with no draft, the composer still works, drawn for dec7 (390 px)
inbox: a done conversation, "Marked done" and Reopen, from the Done filter
inbox: a done conversation, "Marked done" and Reopen, from the Done filter (390 px)
page-menu-phone: the Pages sheet (390 px)
bottom-menu-phone: the Menu sheet (390 px)
find-phone: the Find sheet, empty (390 px)
find-phone: "charged" typed, the matches (390 px)
find-phone: no match, "No matches" (390 px)
inbox: Fledgling, 16 conversations left this month (drawn for billing)
inbox: Fledgling, 16 conversations left this month (drawn for billing) (390 px)
inbox: Fledgling, this month's 100 conversations used (drawn for billing)
inbox: the last payment didn't go through (drawn for billing)
inbox: the last payment didn't go through (drawn for billing) (390 px)
inbox: Kwame's view, the team over Fledgling's 2 seats (drawn for billing)
inbox: Kwame's view, the team over Fledgling's 2 seats (drawn for billing) (390 px)
inbox: the Flock trial ends in 3 days without a card, "Add a card", drawn for dec7
inbox-list-phone: the Flock trial ends in 3 days without a card, "Add a card", drawn for dec7 (390 px)
app-not-found: signed in, "That page isn't here" with Back to the inbox, drawn for dec7
app-not-found-phone: signed in, "That page isn't here" with Back to the inbox, drawn for dec7 (390 px)
app-error: "Something went wrong on our side", Refresh, drawn for dec7
app-error-phone: "Something went wrong on our side", Refresh, drawn for dec7 (390 px)
inbox-list-phone: Fledgling, this month's 100 conversations used (390 px, drawn for billing)
Skip to content
Pages
Inbox
61 open
All
Needs you
Ami handled
Snoozed
Done
Oskar Oyelowo
10:36 AM
How do I invite a teammate?
Hi, how do I invite a teammate to our workspace?
Sent by Ami
Nell Abara
10:31 AM
I was charged twice this month
Hi, I just looked at our card statement and Bird Seed charged us twice on November 3rd. Same amount both times. Can you
Ami drafted
Cedric Quennell
10:20 AM
Different rates for weekends
We bill weekend work at a higher rate. Could the rate depend on the day?
Needs you
Bastien Gentile
10:16 AM
Remove a client
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Naomi Quiroga
10:14 AM
Add a second admin
Can another person manage billing for us?
Sent by Ami
Edda Bellweather
10:10 AM
Thanks to the whole team
Thanks to the whole team for the new invoice layout, our clients love it.
Sent by Ami
Viktor Elmgren
10:05 AM
Changing our renewal terms
Hi, our renewal is coming up on December 1st. Before we sign again we'd like to talk about a two-year term, and whether
Needs you
Ines Grimaldi
10:05 AM
Link time entries to calendar events
Can time entries be created from my calendar events?
Needs you
Chidi Kovalenko
10:02 AM
Reset my password
I forgot my password, how do I reset it?
Sent by Ami
Anders Koll
10:02 AM
Need an invoice with our VAT number
Could you add our VAT ID to the October invoice? We need it for our accountant, and the one we received does not show
Ami drafted
Hana Morikawa
9:47 AM
Switching from monthly to annual
We would like to move to annual billing. Can you tell us what the prorated amount would be for this month?
Needs you
Ines Okafor
9:40 AM
A budget alert on projects
I'd love an alert when a project reaches 80 percent of its budget.
Sent by Ami
Lior Sefton
9:40 AM
Logo paste ignored by the new editor
Cannot paste a logo into an invoice note, the new editor ignores it.
Ami drafted
Asha Ibarra
9:36 AM
Pause the timer
Is there a pause button on the timer?
Sent by Ami
Selma Valdez
9:31 AM
Track time from my phone
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Chidi Nakagawa
9:33 AM
Timesheets vanished after the sync
All of last week's timesheets are gone after the overnight sync. This is urgent, we invoice today.
Needs you
Fabio Strand
9:30 AM
Share a report with a client
How do I share a report with a client?
Sent by Ami
Naomi Rowntree
9:28 AM
Where are my exports?
I pressed Export but I cannot find the file. Where do my exports go?
Sent by Ami
Paola Benedetti
9:22 AM
Second time asking about data deletion
This is the second time I am asking about deleting our data, and nobody has answered me yet. Please write back today.
Needs you
Luz Yardley
9:20 AM
Great support
Just wanted to say your support has been wonderful.
Sent by Ami
Yusuf Rahal
9:15 AM
Receipt went to the wrong email
Our receipts still go to someone who left the company. Can you send them to our finance address instead?
Sent by Ami
Zane Yamamoto
9:05 AM
Image paste broken in the new editor
Image paste is broken in the new invoice editor.
Ami drafted
Alba Thackeray
8:55 AM
Zapier connection
Do you have a Zapier connection?
Sent by Ami
Ilse Okafor
8:52 AM
Merge two projects
We made two projects for the same client, can they be merged?
Sent by Ami
Anselm Radcliffe
8:48 AM
Set an hourly rate per project
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Saoirse Okafor
8:48 AM
Set a weekly hours reminder
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Vera Gentile
8:46 AM
Import entries from a spreadsheet
Can I import time entries from a spreadsheet?
Sent by Ami
Agnes Okonkwo
8:40 AM
Best timesheets I've used
This is the best timesheet tool I've used in ten years of freelancing.
Sent by Ami
Abel Tennant
8:35 AM
Archive a finished project
How do I archive a project that is finished?
Sent by Ami
Perrin Novak
8:15 AM
Screenshot paste does nothing in invoices
Pasting a screenshot into an invoice does nothing since the new editor.
Ami drafted
Ravi Kasprzak
8:10 AM
Per-client reports
Can you add a report that groups hours by client?
Sent by Ami
Clio Winslow
8:12 AM
Whole team locked out
Nobody on our team of 15 can sign in since 8 this morning. We have a client deadline today.
Needs you
Zora Faulkner
8:05 AM
Invoice PDF cuts off the last line
The last line item is cut off in the PDF of our latest invoice.
Needs you
Elodie Sandoval
8:00 AM
Thank you for the quick answer
Thank you for the quick answer yesterday, it fixed everything.
Sent by Ami
Calla Rowntree
7:57 AM
Edit a time entry
I logged hours on the wrong day, can I edit the entry?
Sent by Ami
Jarek Strand
7:51 AM
Send an invoice to a client
How do I send an invoice to one of my clients?
Sent by Ami
Cedric Yamamoto
7:30 AM
Recurring invoices
Is there a way to set up an invoice that repeats every month?
Sent by Ami
Eero Salazar
7:20 AM
Can't paste images into invoices
Can't paste images into invoices
Ami drafted
Hallie Grimaldi
7:15 AM
You saved my launch
You saved my launch. The invoice fix came exactly when we needed it, thank you!
Sent by Ami
Yara Rowntree
7:03 AM
Download all my invoices
How can I download every invoice from this year?
Sent by Ami
Bastien Fenwick
6:50 AM
Invoice reminders by text message
Could invoices send a reminder by text message as well as email?
Sent by Ami
Emre Dunmore
6:33 AM
Rename a project
Thanks. One more thing: does this work for contractors too?
Sent by Ami
Pablo Kettering
6:19 AM
Change the invoice currency
Can invoices be in euros instead of dollars?
Sent by Ami
Otti Tennant
6:13 AM
Add a tax rate to invoices
Where can I add tax to my invoices?
Sent by Ami
Linnea Ibarra
6:05 AM
Do you integrate with Jira?
Do you integrate with Jira? We track all our work there.
Sent by Ami
Bryn Yardley
5:58 AM
Change my email
How do I change the email address on my account?
Sent by Ami
Camille Duret
Yesterday
Do you offer a nonprofit discount?
We are a small nonprofit and wondered whether there is a discount for organizations like ours.
Needs you
Cosima Grimaldi
Yesterday
Team timesheet approvals
Could a manager approve timesheets before they go on an invoice?
Sent by Ami
Sunniva Abernathy
Yesterday
Timer keeps running after I stop it
I pressed stop on the timer and it kept counting for another hour.
Needs you
Emeka Nwosu
Yesterday
Can you fill in our security questionnaire?
Our procurement team needs a completed security questionnaire before we can renew. Can you fill in the attached form?
Needs you
Show more
Find
conversations, messages, pages
Menu
Pages
VIEWS
Inbox
61
Flocks
3
Ami
6 drafts
Connectors
6 of 6
PIGEONHOLES
Bug
12
Billing
7
How-to
23
Feature request
9
Urgent
2
Needs a human
3
Kind words
5
Shooed
64
Edit pigeonholes
```

## Screens: Billing

### billing

*screen.* 



Root classes: `pg-shell`.

Built from: App shell.

**/billing, Bird Seed on Flock, as Wren** (`billing.html#billing`, 1440×1000)

```text
Drawn for v1 from the live app's components and words; the live app at 0c4728db has no billing page. One state shows at a time:
billing: /billing, Bird Seed on Flock, as Wren
billing: /billing, Bird Seed on Flock, as Wren (390 px)
billing-fledgling: a new workspace on Fledgling, 84 of 100 conversations used
billing-fledgling: a new workspace on Fledgling (390 px)
billing-trial: the Flock trial, 9 days left
billing-trial: the Flock trial, 9 days left (390 px)
billing-past-due: the last payment didn't go through
billing-past-due: the last payment didn't go through (390 px)
billing-cancelled: Flock cancelled, running until December 18
billing-cancelled: Flock cancelled, running until December 18 (390 px)
billing-cancel: "Cancel Flock?", the confirmation
billing-cancel: "Cancel Flock?", the confirmation (390 px)
billing-teammate: Kwame's view, Wren manages billing
billing-teammate: Kwame's view, Wren manages billing (390 px)
billing-receipt: the November 18 invoice opened as a receipt, drawn for dec7
billing-receipt: the November 18 invoice opened as a receipt, drawn for dec7 (390 px)
billing-card-added: back from the payment provider during the trial, card added, drawn for dec7
billing-card-added: back from the payment provider during the trial, card added, drawn for dec7 (390 px)
billing-seat-added: Kwame joined, so Flock is 6 seats from the next payment, drawn for dec7
billing-seat-added: Kwame joined, so Flock is 6 seats from the next payment, drawn for dec7 (390 px)
billing-card-changed: back from the payment provider with a new card, drawn for dec7
billing-card-changed: back from the payment provider with a new card, drawn for dec7 (390 px)
billing-payment-fixed: card updated after a declined payment, and the payment went through, drawn for dec7
billing-payment-fixed: card updated after a declined payment, and the payment went through, drawn for dec7 (390 px)
billing-cancelled-ended: December 19, Flock ended and Bird Seed is on Fledgling, as Wren, drawn for dec7
billing-cancelled-ended: December 19, Flock ended and Bird Seed is on Fledgling, as Wren, drawn for dec7 (390 px)
Skip to content
pigeon
Inbox
61
Flocks
3
Ami
6 drafts
Connectors
6 of 6
PIGEONHOLES
Edit
Bug
12
Billing
7
How-to
23
Feature request
9
Urgent
2
Needs a human
3
Kind words
5
Shooed
64
+
New pigeonhole
Feedback
0
WC
Wren Castellanos
Head of customers
Billing
Flock
Paid monthly
$29 per seat, monthly. Everything a growing support team needs.
5
seats in use
$145.00
a month
Next payment
$145.00 on December 18
Card
Visa ending 4242
Change card
Cancel Flock
Invoices
November 18
Flock, 5 seats
$145.00
Paid
Receipt
October 18
Flock, 5 seats
$145.00
Paid
Receipt
September 18
Flock, 5 seats
$145.00
Paid
Receipt
Seats
Everyone on the team is a seat. On Flock each seat is $29.00 a month, and a new seat starts when the person you invite joins.
Open Team
Plans
Fledgling
$0
For teams finding their wings. 100 conversations a month, 2 seats.
Flock
Your plan
$29 per seat, monthly
Everything a growing support team needs. Unlimited conversations.
Airforce
Let's talk
For companies with rules about birds. Single sign-on, data residency, a named human.
Compare plans
```

**/billing, Bird Seed on Flock, as Wren (390 px)** (`billing.html#billing-phone`, 390×844)

```text
Drawn for v1 from the live app's components and words; the live app at 0c4728db has no billing page. One state shows at a time:
billing: /billing, Bird Seed on Flock, as Wren
billing: /billing, Bird Seed on Flock, as Wren (390 px)
billing-fledgling: a new workspace on Fledgling, 84 of 100 conversations used
billing-fledgling: a new workspace on Fledgling (390 px)
billing-trial: the Flock trial, 9 days left
billing-trial: the Flock trial, 9 days left (390 px)
billing-past-due: the last payment didn't go through
billing-past-due: the last payment didn't go through (390 px)
billing-cancelled: Flock cancelled, running until December 18
billing-cancelled: Flock cancelled, running until December 18 (390 px)
billing-cancel: "Cancel Flock?", the confirmation
billing-cancel: "Cancel Flock?", the confirmation (390 px)
billing-teammate: Kwame's view, Wren manages billing
billing-teammate: Kwame's view, Wren manages billing (390 px)
billing-receipt: the November 18 invoice opened as a receipt, drawn for dec7
billing-receipt: the November 18 invoice opened as a receipt, drawn for dec7 (390 px)
billing-card-added: back from the payment provider during the trial, card added, drawn for dec7
billing-card-added: back from the payment provider during the trial, card added, drawn for dec7 (390 px)
billing-seat-added: Kwame joined, so Flock is 6 seats from the next payment, drawn for dec7
billing-seat-added: Kwame joined, so Flock is 6 seats from the next payment, drawn for dec7 (390 px)
billing-card-changed: back from the payment provider with a new card, drawn for dec7
billing-card-changed: back from the payment provider with a new card, drawn for dec7 (390 px)
billing-payment-fixed: card updated after a declined payment, and the payment went through, drawn for dec7
billing-payment-fixed: card updated after a declined payment, and the payment went through, drawn for dec7 (390 px)
billing-cancelled-ended: December 19, Flock ended and Bird Seed is on Fledgling, as Wren, drawn for dec7
billing-cancelled-ended: December 19, Flock ended and Bird Seed is on Fledgling, as Wren, drawn for dec7 (390 px)
Skip to content
Pages
Billing
Flock
Paid monthly
$29 per seat, monthly. Everything a growing support team needs.
5
seats in use
$145.00
a month
Next payment
$145.00 on December 18
Card
Visa ending 4242
Change card
Cancel Flock
Invoices
November 18
Flock, 5 seats
$145.00
Paid
Receipt
October 18
Flock, 5 seats
$145.00
Paid
Receipt
September 18
Flock, 5 seats
$145.00
Paid
Receipt
Seats
Everyone on the team is a seat. On Flock each seat is $29.00 a month, and a new seat starts when the person you invite joins.
Open Team
Plans
Fledgling
$0
For teams finding their wings. 100 conversations a month, 2 seats.
Flock
Your plan
$29 per seat, monthly
Everything a growing support team needs. Unlimited conversations.
Airforce
Let's talk
For companies with rules about birds. Single sign-on, data residency, a named human.
Compare plans
Find
conversations, messages, pages
Menu
```

## Screens: Chat widget

### chat-widget

*screen.* 



Root classes: `pg-notice`.

Built from: Widget page.

**a customer's page with the snippet, the launcher closed** (`customer.html#chat-widget-launcher`, 1440×1000)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
customer-help: /help/export-to-csv, with the chat launcher
customer-help: /help/export-to-csv, with the chat launcher (390 px)
chat-widget: a customer's page with the snippet, the launcher closed
chat-widget: a customer's page with the snippet, the launcher closed (390 px)
chat-widget: open and empty, the starter prompts and "Talk to a person"
chat-widget: open and empty, the starter prompts and "Talk to a person" (390 px)
chat-widget: after a starter prompt, with Ami's answer
chat-widget: after a starter prompt, with Ami's answer (390 px)
chat-widget: after "Talk to a person", waiting for a person
chat-widget: after "Talk to a person", waiting for a person (390 px)
chat-widget: /widget from a site the team has not allowed
chat-widget: /widget from a site the team has not allowed (390 px)
chat-widget: /widget with no key, "This chat is not set up"
chat-widget: /widget with no key, "This chat is not set up" (390 px)
Bird Seed docs
A customer's own page, with the Pigeon snippet installed.
```

**a customer's page with the snippet, the launcher closed (390 px)** (`customer.html#chat-widget-launcher-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
customer-help: /help/export-to-csv, with the chat launcher
customer-help: /help/export-to-csv, with the chat launcher (390 px)
chat-widget: a customer's page with the snippet, the launcher closed
chat-widget: a customer's page with the snippet, the launcher closed (390 px)
chat-widget: open and empty, the starter prompts and "Talk to a person"
chat-widget: open and empty, the starter prompts and "Talk to a person" (390 px)
chat-widget: after a starter prompt, with Ami's answer
chat-widget: after a starter prompt, with Ami's answer (390 px)
chat-widget: after "Talk to a person", waiting for a person
chat-widget: after "Talk to a person", waiting for a person (390 px)
chat-widget: /widget from a site the team has not allowed
chat-widget: /widget from a site the team has not allowed (390 px)
chat-widget: /widget with no key, "This chat is not set up"
chat-widget: /widget with no key, "This chat is not set up" (390 px)
Bird Seed docs
A customer's own page, with the Pigeon snippet installed.
```

### customer-help

*screen.* 



Root classes: `pg-notice`.

Built from: Widget page.

**/help/export-to-csv, with the chat launcher** (`customer.html#customer-help`, 1440×1000)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
customer-help: /help/export-to-csv, with the chat launcher
customer-help: /help/export-to-csv, with the chat launcher (390 px)
chat-widget: a customer's page with the snippet, the launcher closed
chat-widget: a customer's page with the snippet, the launcher closed (390 px)
chat-widget: open and empty, the starter prompts and "Talk to a person"
chat-widget: open and empty, the starter prompts and "Talk to a person" (390 px)
chat-widget: after a starter prompt, with Ami's answer
chat-widget: after a starter prompt, with Ami's answer (390 px)
chat-widget: after "Talk to a person", waiting for a person
chat-widget: after "Talk to a person", waiting for a person (390 px)
chat-widget: /widget from a site the team has not allowed
chat-widget: /widget from a site the team has not allowed (390 px)
chat-widget: /widget with no key, "This chat is not set up"
chat-widget: /widget with no key, "This chat is not set up" (390 px)
bird seed help
Guides / Exporting
Export timesheets to CSV
Known issue. Exports fail in Safari right now. A fix is in review. Chrome and Firefox work.
Open any project, choose the date range you need, and press Export. The file downloads with one row per time entry.
Exports include who tracked the time, which project it belongs to, the hours, and the rate.
Ami
Bird Seed's AI agent. A person is one tap away.
Ask a question
Ami answers first. Choose Talk to a person at any time.
I have a question about billing
Something isn't working
How do I get started?
Talk to a person
Send
```

**/help/export-to-csv, with the chat launcher (390 px)** (`customer.html#customer-help-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
customer-help: /help/export-to-csv, with the chat launcher
customer-help: /help/export-to-csv, with the chat launcher (390 px)
chat-widget: a customer's page with the snippet, the launcher closed
chat-widget: a customer's page with the snippet, the launcher closed (390 px)
chat-widget: open and empty, the starter prompts and "Talk to a person"
chat-widget: open and empty, the starter prompts and "Talk to a person" (390 px)
chat-widget: after a starter prompt, with Ami's answer
chat-widget: after a starter prompt, with Ami's answer (390 px)
chat-widget: after "Talk to a person", waiting for a person
chat-widget: after "Talk to a person", waiting for a person (390 px)
chat-widget: /widget from a site the team has not allowed
chat-widget: /widget from a site the team has not allowed (390 px)
chat-widget: /widget with no key, "This chat is not set up"
chat-widget: /widget with no key, "This chat is not set up" (390 px)
bird seed help
Guides / Exporting
Export timesheets to CSV
Known issue. Exports fail in Safari right now. A fix is in review. Chrome and Firefox work.
Open any project, choose the date range you need, and press Export. The file downloads with one row per time entry.
Exports include who tracked the time, which project it belongs to, the hours, and the rate.
Ami
Bird Seed's AI agent. A person is one tap away.
Ask a question
Ami answers first. Choose Talk to a person at any time.
I have a question about billing
Something isn't working
How do I get started?
Talk to a person
Send
```

## Screens: Connectors

### connector-disconnect

*screen.* 



Root classes: `pg-shell`.

Built from: App shell.

**Gmail, what stops and what stays, drawn for dec7** (`connect.html#connector-disconnect`, 1440×1000)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
connectors: /connectors, 6 of 6 connected
connectors: /connectors, 6 of 6 connected (390 px)
connectors: Gmail disconnected, 5 of 6 connected, drawn for dec7
connectors: Gmail disconnected, 5 of 6 connected, drawn for dec7 (390 px)
connectors: Stripe needs attention, 5 of 6 connected, drawn for dec7
connectors: Stripe needs attention, 5 of 6 connected, drawn for dec7 (390 px)
connectors: back from Slack after saying no, drawn for dec7
connectors: back from Slack after saying no, drawn for dec7 (390 px)
connector-manage: Gmail
connector-manage: Gmail (390 px)
connector-disconnect: Gmail, what stops and what stays, drawn for dec7
connector-disconnect: Gmail, what stops and what stays, drawn for dec7 (390 px)
connector-manage: Slack
connector-manage: Slack (390 px)
connector-manage: Chat widget
connector-manage: Chat widget (390 px)
connector-manage: Chat widget, "Copy snippet" turned into "Copied", drawn for dec7
connector-manage: Chat widget, "Copy snippet" turned into "Copied", drawn for dec7 (390 px)
connector-manage: Chat widget, a second allowed site added, drawn for dec7
connector-manage: Chat widget, a second allowed site added, drawn for dec7 (390 px)
connector-manage: Stripe
connector-manage: Stripe (390 px)
connector-manage: Notion
connector-manage: Notion (390 px)
connector-manage: GitHub
connector-manage: GitHub (390 px)
connector-permission: Stripe, "Paste a key"
connector-permission: Stripe, "Paste a key" (390 px)
connector-permission: Stripe, a secret key typed, the refusal line
connector-permission: Stripe, a secret key typed, the refusal line (390 px)
connector-permission: Stripe, a live account refused, drawn for dec7
connector-permission: Stripe, a live account refused, drawn for dec7 (390 px)
connector-permission: GitHub
connector-permission: GitHub (390 px)
Skip to content
pigeon
Inbox
61
Flocks
3
Ami
6 drafts
Connectors
6 of 6
PIGEONHOLES
Edit
Bug
12
Billing
7
How-to
23
Feature request
9
Urgent
2
Needs a human
3
Kind words
5
Shooed
64
+
New pigeonhole
Ami is working
38 answered alone today. 6 drafts wait for you.
Feedback
0
WC
Wren Castellanos
Head of customers
Connectors
Everything Ami can see and touch. Each connector says exactly what it allows, and you can pull any of them at any time.
6 of 6 connected
Incoming messages
The ways customers reach you.
Gmail
Connected
Your support address. Every email arrives here and replies go out from it.
support@birdseed.example / read, send
Manage
Slack
Connected
Shared customer channels become conversations. The team gets pinged in #support.
3 shared channels / read, post
Manage
Chat widget
Connected
The Pigeon chat bubble inside your product. Ami answers there first.
Installed on app and docs / 2 sites
Manage
Context for replies
The facts Ami checks before writing a word.
Stripe
Connected
Charges, plans, and invoices, so billing answers are right the first time.
Bird Seed, test mode / read charges / refund up to $200
Manage
Notion
Connected
Your help pages and internal notes. Ami quotes them and links the source.
142 pages / synced just now / read only
Manage
Sentry
Coming soon
Match error spikes to flocks, so every bug report arrives with its stack trace.
Coming in a later version.
Issue tracking
How a complaint turns into a shipped fix.
Linear
Coming soon
A flock becomes an issue, and the status of the issue drives the flock.
Coming in a later version.
GitHub
Connected
When the fix merges and deploys, Return flight tells everyone who asked.
birdseed/app / issues, pull requests
Manage
Still in the nest
Not built yet. Vote, and the most wanted one ships next.
Jira
23 votes
Link flocks to Jira issues, for teams not on Linear.
I want this
PagerDuty
17 votes
Page whoever is on call when something lands in Urgent.
I want this
HubSpot
12 votes
See what an account is worth next to the conversation.
I want this
Zendesk import
9 votes
Bring your history over and switch in an afternoon.
I want this
Disconnect Gmail?
Pigeon stops using support@birdseed.example.
What stops
New mail to support@birdseed.example no longer arrives in Pigeon
Replies, holding replies, flock updates and Return flight notes can no longer go out from it
What stays
Every past conversation, fact and log line stays.
You can connect Gmail again at any time.
Keep Gmail
Disconnect Gmail
```

**Gmail, what stops and what stays, drawn for dec7 (390 px)** (`connect.html#connector-disconnect-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
connectors: /connectors, 6 of 6 connected
connectors: /connectors, 6 of 6 connected (390 px)
connectors: Gmail disconnected, 5 of 6 connected, drawn for dec7
connectors: Gmail disconnected, 5 of 6 connected, drawn for dec7 (390 px)
connectors: Stripe needs attention, 5 of 6 connected, drawn for dec7
connectors: Stripe needs attention, 5 of 6 connected, drawn for dec7 (390 px)
connectors: back from Slack after saying no, drawn for dec7
connectors: back from Slack after saying no, drawn for dec7 (390 px)
connector-manage: Gmail
connector-manage: Gmail (390 px)
connector-disconnect: Gmail, what stops and what stays, drawn for dec7
connector-disconnect: Gmail, what stops and what stays, drawn for dec7 (390 px)
connector-manage: Slack
connector-manage: Slack (390 px)
connector-manage: Chat widget
connector-manage: Chat widget (390 px)
connector-manage: Chat widget, "Copy snippet" turned into "Copied", drawn for dec7
connector-manage: Chat widget, "Copy snippet" turned into "Copied", drawn for dec7 (390 px)
connector-manage: Chat widget, a second allowed site added, drawn for dec7
connector-manage: Chat widget, a second allowed site added, drawn for dec7 (390 px)
connector-manage: Stripe
connector-manage: Stripe (390 px)
connector-manage: Notion
connector-manage: Notion (390 px)
connector-manage: GitHub
connector-manage: GitHub (390 px)
connector-permission: Stripe, "Paste a key"
connector-permission: Stripe, "Paste a key" (390 px)
connector-permission: Stripe, a secret key typed, the refusal line
connector-permission: Stripe, a secret key typed, the refusal line (390 px)
connector-permission: Stripe, a live account refused, drawn for dec7
connector-permission: Stripe, a live account refused, drawn for dec7 (390 px)
connector-permission: GitHub
connector-permission: GitHub (390 px)
Skip to content
Pages
Connectors
Everything Ami can see and touch. Each connector says exactly what it allows, and you can pull any of them at any time.
6 of 6 connected
Incoming messages
The ways customers reach you.
Gmail
Connected
Your support address. Every email arrives here and replies go out from it.
support@birdseed.example / read, send
Manage
Slack
Connected
Shared customer channels become conversations. The team gets pinged in #support.
3 shared channels / read, post
Manage
Chat widget
Connected
The Pigeon chat bubble inside your product. Ami answers there first.
Installed on app and docs / 2 sites
Manage
Context for replies
The facts Ami checks before writing a word.
Stripe
Connected
Charges, plans, and invoices, so billing answers are right the first time.
Bird Seed, test mode / read charges / refund up to $200
Manage
Notion
Connected
Your help pages and internal notes. Ami quotes them and links the source.
142 pages / synced just now / read only
Manage
Sentry
Coming soon
Match error spikes to flocks, so every bug report arrives with its stack trace.
Coming in a later version.
Issue tracking
How a complaint turns into a shipped fix.
Linear
Coming soon
A flock becomes an issue, and the status of the issue drives the flock.
Coming in a later version.
GitHub
Connected
When the fix merges and deploys, Return flight tells everyone who asked.
birdseed/app / issues, pull requests
Manage
Still in the nest
Not built yet. Vote, and the most wanted one ships next.
Jira
23 votes
Link flocks to Jira issues, for teams not on Linear.
I want this
PagerDuty
17 votes
Page whoever is on call when something lands in Urgent.
I want this
HubSpot
12 votes
See what an account is worth next to the conversation.
I want this
Zendesk import
9 votes
Bring your history over and switch in an afternoon.
I want this
Find
conversations, messages, pages
Menu
Disconnect Gmail?
Pigeon stops using support@birdseed.example.
What stops
New mail to support@birdseed.example no longer arrives in Pigeon
Replies, holding replies, flock updates and Return flight notes can no longer go out from it
What stays
Every past conversation, fact and log line stays.
You can connect Gmail again at any time.
Keep Gmail
Disconnect Gmail
```

### connector-manage

*screen.* 



Root classes: `pg-shell`.

Built from: App shell.

**Gmail** (`connect.html#connector-manage-gmail`, 1440×1000)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
connectors: /connectors, 6 of 6 connected
connectors: /connectors, 6 of 6 connected (390 px)
connectors: Gmail disconnected, 5 of 6 connected, drawn for dec7
connectors: Gmail disconnected, 5 of 6 connected, drawn for dec7 (390 px)
connectors: Stripe needs attention, 5 of 6 connected, drawn for dec7
connectors: Stripe needs attention, 5 of 6 connected, drawn for dec7 (390 px)
connectors: back from Slack after saying no, drawn for dec7
connectors: back from Slack after saying no, drawn for dec7 (390 px)
connector-manage: Gmail
connector-manage: Gmail (390 px)
connector-disconnect: Gmail, what stops and what stays, drawn for dec7
connector-disconnect: Gmail, what stops and what stays, drawn for dec7 (390 px)
connector-manage: Slack
connector-manage: Slack (390 px)
connector-manage: Chat widget
connector-manage: Chat widget (390 px)
connector-manage: Chat widget, "Copy snippet" turned into "Copied", drawn for dec7
connector-manage: Chat widget, "Copy snippet" turned into "Copied", drawn for dec7 (390 px)
connector-manage: Chat widget, a second allowed site added, drawn for dec7
connector-manage: Chat widget, a second allowed site added, drawn for dec7 (390 px)
connector-manage: Stripe
connector-manage: Stripe (390 px)
connector-manage: Notion
connector-manage: Notion (390 px)
connector-manage: GitHub
connector-manage: GitHub (390 px)
connector-permission: Stripe, "Paste a key"
connector-permission: Stripe, "Paste a key" (390 px)
connector-permission: Stripe, a secret key typed, the refusal line
connector-permission: Stripe, a secret key typed, the refusal line (390 px)
connector-permission: Stripe, a live account refused, drawn for dec7
connector-permission: Stripe, a live account refused, drawn for dec7 (390 px)
connector-permission: GitHub
connector-permission: GitHub (390 px)
Skip to content
pigeon
Inbox
61
Flocks
3
Ami
6 drafts
Connectors
6 of 6
PIGEONHOLES
Edit
Bug
12
Billing
7
How-to
23
Feature request
9
Urgent
2
Needs a human
3
Kind words
5
Shooed
64
+
New pigeonhole
Ami is working
38 answered alone today. 6 drafts wait for you.
Feedback
0
WC
Wren Castellanos
Head of customers
Connectors
Everything Ami can see and touch. Each connector says exactly what it allows, and you can pull any of them at any time.
6 of 6 connected
Incoming messages
The ways customers reach you.
Gmail
Connected
Your support address. Every email arrives here and replies go out from it.
support@birdseed.example / read, send
Manage
Slack
Connected
Shared customer channels become conversations. The team gets pinged in #support.
3 shared channels / read, post
Manage
Chat widget
Connected
The Pigeon chat bubble inside your product. Ami answers there first.
Installed on app and docs / 2 sites
Manage
Context for replies
The facts Ami checks before writing a word.
Stripe
Connected
Charges, plans, and invoices, so billing answers are right the first time.
Bird Seed, test mode / read charges / refund up to $200
Manage
Notion
Connected
Your help pages and internal notes. Ami quotes them and links the source.
142 pages / synced just now / read only
Manage
Sentry
Coming soon
Match error spikes to flocks, so every bug report arrives with its stack trace.
Coming in a later version.
Issue tracking
How a complaint turns into a shipped fix.
Linear
Coming soon
A flock becomes an issue, and the status of the issue drives the flock.
Coming in a later version.
GitHub
Connected
When the fix merges and deploys, Return flight tells everyone who asked.
birdseed/app / issues, pull requests
Manage
Still in the nest
Not built yet. Vote, and the most wanted one ships next.
Jira
23 votes
Link flocks to Jira issues, for teams not on Linear.
I want this
PagerDuty
17 votes
Page whoever is on call when something lands in Urgent.
I want this
HubSpot
12 votes
See what an account is worth next to the conversation.
I want this
Zendesk import
9 votes
Bring your history over and switch in an afternoon.
I want this
Gmail
support@birdseed.example / read, send
What Ami reads
Mail sent to support@birdseed.example, and the conversations it belongs to
What Pigeon does
Sends replies, holding replies, flock updates and Return flight notes from support@birdseed.example
Connected Sep 14, 9:05 AM by Wren.
Disconnect
Close
```

**Gmail (390 px)** (`connect.html#connector-manage-gmail-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
connectors: /connectors, 6 of 6 connected
connectors: /connectors, 6 of 6 connected (390 px)
connectors: Gmail disconnected, 5 of 6 connected, drawn for dec7
connectors: Gmail disconnected, 5 of 6 connected, drawn for dec7 (390 px)
connectors: Stripe needs attention, 5 of 6 connected, drawn for dec7
connectors: Stripe needs attention, 5 of 6 connected, drawn for dec7 (390 px)
connectors: back from Slack after saying no, drawn for dec7
connectors: back from Slack after saying no, drawn for dec7 (390 px)
connector-manage: Gmail
connector-manage: Gmail (390 px)
connector-disconnect: Gmail, what stops and what stays, drawn for dec7
connector-disconnect: Gmail, what stops and what stays, drawn for dec7 (390 px)
connector-manage: Slack
connector-manage: Slack (390 px)
connector-manage: Chat widget
connector-manage: Chat widget (390 px)
connector-manage: Chat widget, "Copy snippet" turned into "Copied", drawn for dec7
connector-manage: Chat widget, "Copy snippet" turned into "Copied", drawn for dec7 (390 px)
connector-manage: Chat widget, a second allowed site added, drawn for dec7
connector-manage: Chat widget, a second allowed site added, drawn for dec7 (390 px)
connector-manage: Stripe
connector-manage: Stripe (390 px)
connector-manage: Notion
connector-manage: Notion (390 px)
connector-manage: GitHub
connector-manage: GitHub (390 px)
connector-permission: Stripe, "Paste a key"
connector-permission: Stripe, "Paste a key" (390 px)
connector-permission: Stripe, a secret key typed, the refusal line
connector-permission: Stripe, a secret key typed, the refusal line (390 px)
connector-permission: Stripe, a live account refused, drawn for dec7
connector-permission: Stripe, a live account refused, drawn for dec7 (390 px)
connector-permission: GitHub
connector-permission: GitHub (390 px)
Skip to content
Pages
Connectors
Everything Ami can see and touch. Each connector says exactly what it allows, and you can pull any of them at any time.
6 of 6 connected
Incoming messages
The ways customers reach you.
Gmail
Connected
Your support address. Every email arrives here and replies go out from it.
support@birdseed.example / read, send
Manage
Slack
Connected
Shared customer channels become conversations. The team gets pinged in #support.
3 shared channels / read, post
Manage
Chat widget
Connected
The Pigeon chat bubble inside your product. Ami answers there first.
Installed on app and docs / 2 sites
Manage
Context for replies
The facts Ami checks before writing a word.
Stripe
Connected
Charges, plans, and invoices, so billing answers are right the first time.
Bird Seed, test mode / read charges / refund up to $200
Manage
Notion
Connected
Your help pages and internal notes. Ami quotes them and links the source.
142 pages / synced just now / read only
Manage
Sentry
Coming soon
Match error spikes to flocks, so every bug report arrives with its stack trace.
Coming in a later version.
Issue tracking
How a complaint turns into a shipped fix.
Linear
Coming soon
A flock becomes an issue, and the status of the issue drives the flock.
Coming in a later version.
GitHub
Connected
When the fix merges and deploys, Return flight tells everyone who asked.
birdseed/app / issues, pull requests
Manage
Still in the nest
Not built yet. Vote, and the most wanted one ships next.
Jira
23 votes
Link flocks to Jira issues, for teams not on Linear.
I want this
PagerDuty
17 votes
Page whoever is on call when something lands in Urgent.
I want this
HubSpot
12 votes
See what an account is worth next to the conversation.
I want this
Zendesk import
9 votes
Bring your history over and switch in an afternoon.
I want this
Find
conversations, messages, pages
Menu
Gmail
support@birdseed.example / read, send
What Ami reads
Mail sent to support@birdseed.example, and the conversations it belongs to
What Pigeon does
Sends replies, holding replies, flock updates and Return flight notes from support@birdseed.example
Connected Sep 14, 9:05 AM by Wren.
Disconnect
Close
```

### connector-permission

*screen.* 



Root classes: `pg-shell`.

Built from: App shell.

**Stripe, "Paste a key"** (`connect.html#connector-permission-stripe`, 1440×1000)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
connectors: /connectors, 6 of 6 connected
connectors: /connectors, 6 of 6 connected (390 px)
connectors: Gmail disconnected, 5 of 6 connected, drawn for dec7
connectors: Gmail disconnected, 5 of 6 connected, drawn for dec7 (390 px)
connectors: Stripe needs attention, 5 of 6 connected, drawn for dec7
connectors: Stripe needs attention, 5 of 6 connected, drawn for dec7 (390 px)
connectors: back from Slack after saying no, drawn for dec7
connectors: back from Slack after saying no, drawn for dec7 (390 px)
connector-manage: Gmail
connector-manage: Gmail (390 px)
connector-disconnect: Gmail, what stops and what stays, drawn for dec7
connector-disconnect: Gmail, what stops and what stays, drawn for dec7 (390 px)
connector-manage: Slack
connector-manage: Slack (390 px)
connector-manage: Chat widget
connector-manage: Chat widget (390 px)
connector-manage: Chat widget, "Copy snippet" turned into "Copied", drawn for dec7
connector-manage: Chat widget, "Copy snippet" turned into "Copied", drawn for dec7 (390 px)
connector-manage: Chat widget, a second allowed site added, drawn for dec7
connector-manage: Chat widget, a second allowed site added, drawn for dec7 (390 px)
connector-manage: Stripe
connector-manage: Stripe (390 px)
connector-manage: Notion
connector-manage: Notion (390 px)
connector-manage: GitHub
connector-manage: GitHub (390 px)
connector-permission: Stripe, "Paste a key"
connector-permission: Stripe, "Paste a key" (390 px)
connector-permission: Stripe, a secret key typed, the refusal line
connector-permission: Stripe, a secret key typed, the refusal line (390 px)
connector-permission: Stripe, a live account refused, drawn for dec7
connector-permission: Stripe, a live account refused, drawn for dec7 (390 px)
connector-permission: GitHub
connector-permission: GitHub (390 px)
Skip to content
pigeon
Inbox
61
Flocks
3
Ami
6 drafts
Connectors
5 of 6
PIGEONHOLES
Edit
Bug
12
Billing
7
How-to
23
Feature request
9
Urgent
2
Needs a human
3
Kind words
5
Shooed
64
+
New pigeonhole
Ami is working
38 answered alone today. 6 drafts wait for you.
Feedback
0
WC
Wren Castellanos
Head of customers
Connectors
Everything Ami can see and touch. Each connector says exactly what it allows, and you can pull any of them at any time.
5 of 6 connected
Incoming messages
The ways customers reach you.
Gmail
Connected
Your support address. Every email arrives here and replies go out from it.
support@birdseed.example / read, send
Manage
Slack
Connected
Shared customer channels become conversations. The team gets pinged in #support.
3 shared channels / read, post
Manage
Chat widget
Connected
The Pigeon chat bubble inside your product. Ami answers there first.
Installed on app and docs / 2 sites
Manage
Context for replies
The facts Ami checks before writing a word.
Stripe
Not connected
Charges, plans, and invoices, so billing answers are right the first time.
Asks for: read charges, refund up to $200
Connect Stripe
Notion
Connected
Your help pages and internal notes. Ami quotes them and links the source.
142 pages / synced just now / read only
Manage
Sentry
Coming soon
Match error spikes to flocks, so every bug report arrives with its stack trace.
Coming in a later version.
Issue tracking
How a complaint turns into a shipped fix.
Linear
Coming soon
A flock becomes an issue, and the status of the issue drives the flock.
Coming in a later version.
GitHub
Connected
When the fix merges and deploys, Return flight tells everyone who asked.
birdseed/app / issues, pull requests
Manage
Still in the nest
Not built yet. Vote, and the most wanted one ships next.
Jira
23 votes
Link flocks to Jira issues, for teams not on Linear.
I want this
PagerDuty
17 votes
Page whoever is on call when something lands in Urgent.
I want this
HubSpot
12 votes
See what an account is worth next to the conversation.
I want this
Zendesk import
9 votes
Bring your history over and switch in an afternoon.
I want this
Connect Stripe
Pigeon will ask Stripe for:
Read a customer's charges, plan, seats and invoices
Refund one charge, up to $200
Pigeon will never:
Charge a card or change a plan
How do you want to connect?
Paste a key
Connect with Stripe
In Stripe, open Developers, then API keys, and start a new key: Create restricted key, or Create secret key when that is the only button.
When Stripe asks you to assign permissions, choose Custom permissions. Not a template, and never Full access.
Set Customers, Charges, Invoices and Subscriptions to Read, and Refunds to Write. Leave everything else at None.
Name the key Pigeon, create it, and paste it here.
A key starting Use a key starting rk_test_, which reads test data only. Pigeon refuses a live key, and a key starting sk_, which can do far more than Pigeon needs.
Restricted key
Connect Stripe
Cancel
```

**Stripe, "Paste a key" (390 px)** (`connect.html#connector-permission-stripe-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
connectors: /connectors, 6 of 6 connected
connectors: /connectors, 6 of 6 connected (390 px)
connectors: Gmail disconnected, 5 of 6 connected, drawn for dec7
connectors: Gmail disconnected, 5 of 6 connected, drawn for dec7 (390 px)
connectors: Stripe needs attention, 5 of 6 connected, drawn for dec7
connectors: Stripe needs attention, 5 of 6 connected, drawn for dec7 (390 px)
connectors: back from Slack after saying no, drawn for dec7
connectors: back from Slack after saying no, drawn for dec7 (390 px)
connector-manage: Gmail
connector-manage: Gmail (390 px)
connector-disconnect: Gmail, what stops and what stays, drawn for dec7
connector-disconnect: Gmail, what stops and what stays, drawn for dec7 (390 px)
connector-manage: Slack
connector-manage: Slack (390 px)
connector-manage: Chat widget
connector-manage: Chat widget (390 px)
connector-manage: Chat widget, "Copy snippet" turned into "Copied", drawn for dec7
connector-manage: Chat widget, "Copy snippet" turned into "Copied", drawn for dec7 (390 px)
connector-manage: Chat widget, a second allowed site added, drawn for dec7
connector-manage: Chat widget, a second allowed site added, drawn for dec7 (390 px)
connector-manage: Stripe
connector-manage: Stripe (390 px)
connector-manage: Notion
connector-manage: Notion (390 px)
connector-manage: GitHub
connector-manage: GitHub (390 px)
connector-permission: Stripe, "Paste a key"
connector-permission: Stripe, "Paste a key" (390 px)
connector-permission: Stripe, a secret key typed, the refusal line
connector-permission: Stripe, a secret key typed, the refusal line (390 px)
connector-permission: Stripe, a live account refused, drawn for dec7
connector-permission: Stripe, a live account refused, drawn for dec7 (390 px)
connector-permission: GitHub
connector-permission: GitHub (390 px)
Skip to content
Pages
Connectors
Everything Ami can see and touch. Each connector says exactly what it allows, and you can pull any of them at any time.
5 of 6 connected
Incoming messages
The ways customers reach you.
Gmail
Connected
Your support address. Every email arrives here and replies go out from it.
support@birdseed.example / read, send
Manage
Slack
Connected
Shared customer channels become conversations. The team gets pinged in #support.
3 shared channels / read, post
Manage
Chat widget
Connected
The Pigeon chat bubble inside your product. Ami answers there first.
Installed on app and docs / 2 sites
Manage
Context for replies
The facts Ami checks before writing a word.
Stripe
Not connected
Charges, plans, and invoices, so billing answers are right the first time.
Asks for: read charges, refund up to $200
Connect Stripe
Notion
Connected
Your help pages and internal notes. Ami quotes them and links the source.
142 pages / synced just now / read only
Manage
Sentry
Coming soon
Match error spikes to flocks, so every bug report arrives with its stack trace.
Coming in a later version.
Issue tracking
How a complaint turns into a shipped fix.
Linear
Coming soon
A flock becomes an issue, and the status of the issue drives the flock.
Coming in a later version.
GitHub
Connected
When the fix merges and deploys, Return flight tells everyone who asked.
birdseed/app / issues, pull requests
Manage
Still in the nest
Not built yet. Vote, and the most wanted one ships next.
Jira
23 votes
Link flocks to Jira issues, for teams not on Linear.
I want this
PagerDuty
17 votes
Page whoever is on call when something lands in Urgent.
I want this
HubSpot
12 votes
See what an account is worth next to the conversation.
I want this
Zendesk import
9 votes
Bring your history over and switch in an afternoon.
I want this
Find
conversations, messages, pages
Menu
Connect Stripe
Pigeon will ask Stripe for:
Read a customer's charges, plan, seats and invoices
Refund one charge, up to $200
Pigeon will never:
Charge a card or change a plan
How do you want to connect?
Paste a key
Connect with Stripe
In Stripe, open Developers, then API keys, and start a new key: Create restricted key, or Create secret key when that is the only button.
When Stripe asks you to assign permissions, choose Custom permissions. Not a template, and never Full access.
Set Customers, Charges, Invoices and Subscriptions to Read, and Refunds to Write. Leave everything else at None.
Name the key Pigeon, create it, and paste it here.
A key starting Use a key starting rk_test_, which reads test data only. Pigeon refuses a live key, and a key starting sk_, which can do far more than Pigeon needs.
Restricted key
Connect Stripe
Cancel
```

### connectors

*screen.* 



Root classes: `pg-shell`.

Built from: App shell.

**/connectors, 6 of 6 connected** (`connect.html#connectors`, 1440×1000)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
connectors: /connectors, 6 of 6 connected
connectors: /connectors, 6 of 6 connected (390 px)
connectors: Gmail disconnected, 5 of 6 connected, drawn for dec7
connectors: Gmail disconnected, 5 of 6 connected, drawn for dec7 (390 px)
connectors: Stripe needs attention, 5 of 6 connected, drawn for dec7
connectors: Stripe needs attention, 5 of 6 connected, drawn for dec7 (390 px)
connectors: back from Slack after saying no, drawn for dec7
connectors: back from Slack after saying no, drawn for dec7 (390 px)
connector-manage: Gmail
connector-manage: Gmail (390 px)
connector-disconnect: Gmail, what stops and what stays, drawn for dec7
connector-disconnect: Gmail, what stops and what stays, drawn for dec7 (390 px)
connector-manage: Slack
connector-manage: Slack (390 px)
connector-manage: Chat widget
connector-manage: Chat widget (390 px)
connector-manage: Chat widget, "Copy snippet" turned into "Copied", drawn for dec7
connector-manage: Chat widget, "Copy snippet" turned into "Copied", drawn for dec7 (390 px)
connector-manage: Chat widget, a second allowed site added, drawn for dec7
connector-manage: Chat widget, a second allowed site added, drawn for dec7 (390 px)
connector-manage: Stripe
connector-manage: Stripe (390 px)
connector-manage: Notion
connector-manage: Notion (390 px)
connector-manage: GitHub
connector-manage: GitHub (390 px)
connector-permission: Stripe, "Paste a key"
connector-permission: Stripe, "Paste a key" (390 px)
connector-permission: Stripe, a secret key typed, the refusal line
connector-permission: Stripe, a secret key typed, the refusal line (390 px)
connector-permission: Stripe, a live account refused, drawn for dec7
connector-permission: Stripe, a live account refused, drawn for dec7 (390 px)
connector-permission: GitHub
connector-permission: GitHub (390 px)
Skip to content
pigeon
Inbox
61
Flocks
3
Ami
6 drafts
Connectors
6 of 6
PIGEONHOLES
Edit
Bug
12
Billing
7
How-to
23
Feature request
9
Urgent
2
Needs a human
3
Kind words
5
Shooed
64
+
New pigeonhole
Ami is working
38 answered alone today. 6 drafts wait for you.
Feedback
0
WC
Wren Castellanos
Head of customers
Connectors
Everything Ami can see and touch. Each connector says exactly what it allows, and you can pull any of them at any time.
6 of 6 connected
Incoming messages
The ways customers reach you.
Gmail
Connected
Your support address. Every email arrives here and replies go out from it.
support@birdseed.example / read, send
Manage
Slack
Connected
Shared customer channels become conversations. The team gets pinged in #support.
3 shared channels / read, post
Manage
Chat widget
Connected
The Pigeon chat bubble inside your product. Ami answers there first.
Installed on app and docs / 2 sites
Manage
Context for replies
The facts Ami checks before writing a word.
Stripe
Connected
Charges, plans, and invoices, so billing answers are right the first time.
Bird Seed, test mode / read charges / refund up to $200
Manage
Notion
Connected
Your help pages and internal notes. Ami quotes them and links the source.
142 pages / synced just now / read only
Manage
Sentry
Coming soon
Match error spikes to flocks, so every bug report arrives with its stack trace.
Coming in a later version.
Issue tracking
How a complaint turns into a shipped fix.
Linear
Coming soon
A flock becomes an issue, and the status of the issue drives the flock.
Coming in a later version.
GitHub
Connected
When the fix merges and deploys, Return flight tells everyone who asked.
birdseed/app / issues, pull requests
Manage
Still in the nest
Not built yet. Vote, and the most wanted one ships next.
Jira
23 votes
Link flocks to Jira issues, for teams not on Linear.
I want this
PagerDuty
17 votes
Page whoever is on call when something lands in Urgent.
I want this
HubSpot
12 votes
See what an account is worth next to the conversation.
I want this
Zendesk import
9 votes
Bring your history over and switch in an afternoon.
I want this
```

**/connectors, 6 of 6 connected (390 px)** (`connect.html#connectors-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
connectors: /connectors, 6 of 6 connected
connectors: /connectors, 6 of 6 connected (390 px)
connectors: Gmail disconnected, 5 of 6 connected, drawn for dec7
connectors: Gmail disconnected, 5 of 6 connected, drawn for dec7 (390 px)
connectors: Stripe needs attention, 5 of 6 connected, drawn for dec7
connectors: Stripe needs attention, 5 of 6 connected, drawn for dec7 (390 px)
connectors: back from Slack after saying no, drawn for dec7
connectors: back from Slack after saying no, drawn for dec7 (390 px)
connector-manage: Gmail
connector-manage: Gmail (390 px)
connector-disconnect: Gmail, what stops and what stays, drawn for dec7
connector-disconnect: Gmail, what stops and what stays, drawn for dec7 (390 px)
connector-manage: Slack
connector-manage: Slack (390 px)
connector-manage: Chat widget
connector-manage: Chat widget (390 px)
connector-manage: Chat widget, "Copy snippet" turned into "Copied", drawn for dec7
connector-manage: Chat widget, "Copy snippet" turned into "Copied", drawn for dec7 (390 px)
connector-manage: Chat widget, a second allowed site added, drawn for dec7
connector-manage: Chat widget, a second allowed site added, drawn for dec7 (390 px)
connector-manage: Stripe
connector-manage: Stripe (390 px)
connector-manage: Notion
connector-manage: Notion (390 px)
connector-manage: GitHub
connector-manage: GitHub (390 px)
connector-permission: Stripe, "Paste a key"
connector-permission: Stripe, "Paste a key" (390 px)
connector-permission: Stripe, a secret key typed, the refusal line
connector-permission: Stripe, a secret key typed, the refusal line (390 px)
connector-permission: Stripe, a live account refused, drawn for dec7
connector-permission: Stripe, a live account refused, drawn for dec7 (390 px)
connector-permission: GitHub
connector-permission: GitHub (390 px)
Skip to content
Pages
Connectors
Everything Ami can see and touch. Each connector says exactly what it allows, and you can pull any of them at any time.
6 of 6 connected
Incoming messages
The ways customers reach you.
Gmail
Connected
Your support address. Every email arrives here and replies go out from it.
support@birdseed.example / read, send
Manage
Slack
Connected
Shared customer channels become conversations. The team gets pinged in #support.
3 shared channels / read, post
Manage
Chat widget
Connected
The Pigeon chat bubble inside your product. Ami answers there first.
Installed on app and docs / 2 sites
Manage
Context for replies
The facts Ami checks before writing a word.
Stripe
Connected
Charges, plans, and invoices, so billing answers are right the first time.
Bird Seed, test mode / read charges / refund up to $200
Manage
Notion
Connected
Your help pages and internal notes. Ami quotes them and links the source.
142 pages / synced just now / read only
Manage
Sentry
Coming soon
Match error spikes to flocks, so every bug report arrives with its stack trace.
Coming in a later version.
Issue tracking
How a complaint turns into a shipped fix.
Linear
Coming soon
A flock becomes an issue, and the status of the issue drives the flock.
Coming in a later version.
GitHub
Connected
When the fix merges and deploys, Return flight tells everyone who asked.
birdseed/app / issues, pull requests
Manage
Still in the nest
Not built yet. Vote, and the most wanted one ships next.
Jira
23 votes
Link flocks to Jira issues, for teams not on Linear.
I want this
PagerDuty
17 votes
Page whoever is on call when something lands in Urgent.
I want this
HubSpot
12 votes
See what an account is worth next to the conversation.
I want this
Zendesk import
9 votes
Bring your history over and switch in an afternoon.
I want this
Find
conversations, messages, pages
Menu
```

## Screens: answer

### context-menu-phone

*screen.* 



Root classes: `pg-shell`.

Built from: App shell.

**Nell Abara, the Snooze sheet (Later today, Tomorrow morning, Next Monday), drawn for dec7 ** (`answer.html#inbox-snooze-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
inbox: /inbox/all, the first conversation open
inbox-list-phone: /inbox/all, the list alone, with the dock (390 px)
inbox: one pigeonhole's queue, /inbox/billing
inbox-list-phone: one pigeonhole's queue, /inbox/billing (390 px)
inbox: Nell Abara, "I was charged twice this month", what Ami checked and Ami's draft
inbox-conversation-phone: Nell Abara, "I was charged twice this month", what Ami checked and Ami's draft (390 px)
inbox: Nell Abara, "Sent, and the refund is on its way" with Undo (10), nothing sent yet, drawn for dec7
inbox-conversation-phone: Nell Abara, "Sent, and the refund is on its way" with Undo (10), nothing sent yet, drawn for dec7 (390 px)
inbox: Nell Abara, Ami's reply sent from "Ami at Bird Seed", approved by Wren, $58.00 refunded, drawn for dec7
inbox-conversation-phone: Nell Abara, Ami's reply sent from "Ami at Bird Seed", approved by Wren, $58.00 refunded, drawn for dec7 (390 px)
inbox: Nell Abara, "Take it from here", the draft set aside and an empty composer, drawn for dec7
inbox-conversation-phone: Nell Abara, "Take it from here", the draft set aside and an empty composer, drawn for dec7 (390 px)
inbox: Nell Abara, "The reply was not sent", the draft back with Try again, drawn for dec7
inbox-conversation-phone: Nell Abara, "The reply was not sent", the draft back with Try again, drawn for dec7 (390 px)
inbox: Nell Abara, a teammate approved the same draft first, "That can't be done now", drawn for dec7
inbox-conversation-phone: Nell Abara, a teammate approved the same draft first, "That can't be done now", drawn for dec7 (390 px)
inbox: Cedric Quennell, Ami 52% sure, "Needs you", no draft, Move offered, drawn for dec7
inbox-conversation-phone: Cedric Quennell, Ami 52% sure, "Needs you", no draft, Move offered, drawn for dec7 (390 px)
inbox: Nell Abara, the Snooze menu open (Later today, Tomorrow morning, Next Monday), drawn for dec7
context-menu-phone: Nell Abara, the Snooze sheet (Later today, Tomorrow morning, Next Monday), drawn for dec7 (390 px)
inbox: Billing, the Snoozed filter, one row "Snoozed until tomorrow, 9:00 AM", drawn for dec7
inbox-list-phone: Billing, the Snoozed filter, one row "Snoozed until tomorrow, 9:00 AM", drawn for dec7 (390 px)
inbox: Nell Abara, the Move menu open, listing the other pigeonholes, drawn for dec7
context-menu-phone: Nell Abara, the Move sheet, listing the other pigeonholes, drawn for dec7 (390 px)
inbox: Find, "charged" typed, Nell Abara's conversation found, drawn for dec7
inbox: Find, no match, "No matches", drawn for dec7
inbox: Kind words on the Needs you filter, nothing waiting, drawn for dec7
inbox-list-phone: Kind words on the Needs you filter, nothing waiting, drawn for dec7 (390 px)
inbox: Ami paused, Nell Abara's conversation with no draft, the composer still works, drawn for dec7
inbox-conversation-phone: Ami paused, Nell Abara's conversation with no draft, the composer still works, drawn for dec7 (390 px)
inbox: a done conversation, "Marked done" and Reopen, from the Done filter
inbox: a done conversation, "Marked done" and Reopen, from the Done filter (390 px)
page-menu-phone: the Pages sheet (390 px)
bottom-menu-phone: the Menu sheet (390 px)
find-phone: the Find sheet, empty (390 px)
find-phone: "charged" typed, the matches (390 px)
find-phone: no match, "No matches" (390 px)
inbox: Fledgling, 16 conversations left this month (drawn for billing)
inbox: Fledgling, 16 conversations left this month (drawn for billing) (390 px)
inbox: Fledgling, this month's 100 conversations used (drawn for billing)
inbox: the last payment didn't go through (drawn for billing)
inbox: the last payment didn't go through (drawn for billing) (390 px)
inbox: Kwame's view, the team over Fledgling's 2 seats (drawn for billing)
inbox: Kwame's view, the team over Fledgling's 2 seats (drawn for billing) (390 px)
inbox: the Flock trial ends in 3 days without a card, "Add a card", drawn for dec7
inbox-list-phone: the Flock trial ends in 3 days without a card, "Add a card", drawn for dec7 (390 px)
app-not-found: signed in, "That page isn't here" with Back to the inbox, drawn for dec7
app-not-found-phone: signed in, "That page isn't here" with Back to the inbox, drawn for dec7 (390 px)
app-error: "Something went wrong on our side", Refresh, drawn for dec7
app-error-phone: "Something went wrong on our side", Refresh, drawn for dec7 (390 px)
inbox-list-phone: Fledgling, this month's 100 conversations used (390 px, drawn for billing)
Skip to content
Pages
Back to Billing
I was charged twice this month
Billing
Sorted by Ami, 98% sure
Assigned to Wren
Done
Snooze
Move
Nell Abara at Fieldnote Studio
10:31 AM via Gmail
Hi, I just looked at our card statement and Bird Seed charged us twice on November 3rd. Same amount both times. Can you check and refund one of them? Thanks!
WHAT AMI CHECKED
Stripe
Two charges of $58.00 on Nov 3. The second is a retry of a payment that had already succeeded.
Notion
Refund policy page: duplicate charges are refunded in full, no approval needed under $200.
History
No earlier billing problems. Customer since March 2025.
Ami's draft
Billing is set to Ask first
Hi Nell, you're right, and I'm sorry about that. A payment retry on November 3rd charged your card a second time even though the first had gone through. I've refunded the duplicate $58.00, and it should reach your card in 3 to 5 business days. Nothing else on your account has changed.
Also refund $58.00 in Stripe when this sends
Edit draft
Take it from here
NA
Nell Abara
Fieldnote Studio
nell.abara@fieldnote.example
Plan
Studio, 2 seats
Customer since
Mar 2025
Conversations
4
Last rating
Great
CONNECTED
Stripe customer
2 charges this month
Slack channel
#fieldnote-studio
EARLIER
How do I invite a teammate?
Answered by Ami, Oct 12
Dark mode, please
In a flock of 9, Sep 30
Approve and send
Find
conversations, messages, pages
Menu
Snooze until
Later today
Tomorrow morning
Next Monday
```

**Nell Abara, the Move sheet, listing the other pigeonholes, drawn for dec7 (390 px)** (`answer.html#inbox-move-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
inbox: /inbox/all, the first conversation open
inbox-list-phone: /inbox/all, the list alone, with the dock (390 px)
inbox: one pigeonhole's queue, /inbox/billing
inbox-list-phone: one pigeonhole's queue, /inbox/billing (390 px)
inbox: Nell Abara, "I was charged twice this month", what Ami checked and Ami's draft
inbox-conversation-phone: Nell Abara, "I was charged twice this month", what Ami checked and Ami's draft (390 px)
inbox: Nell Abara, "Sent, and the refund is on its way" with Undo (10), nothing sent yet, drawn for dec7
inbox-conversation-phone: Nell Abara, "Sent, and the refund is on its way" with Undo (10), nothing sent yet, drawn for dec7 (390 px)
inbox: Nell Abara, Ami's reply sent from "Ami at Bird Seed", approved by Wren, $58.00 refunded, drawn for dec7
inbox-conversation-phone: Nell Abara, Ami's reply sent from "Ami at Bird Seed", approved by Wren, $58.00 refunded, drawn for dec7 (390 px)
inbox: Nell Abara, "Take it from here", the draft set aside and an empty composer, drawn for dec7
inbox-conversation-phone: Nell Abara, "Take it from here", the draft set aside and an empty composer, drawn for dec7 (390 px)
inbox: Nell Abara, "The reply was not sent", the draft back with Try again, drawn for dec7
inbox-conversation-phone: Nell Abara, "The reply was not sent", the draft back with Try again, drawn for dec7 (390 px)
inbox: Nell Abara, a teammate approved the same draft first, "That can't be done now", drawn for dec7
inbox-conversation-phone: Nell Abara, a teammate approved the same draft first, "That can't be done now", drawn for dec7 (390 px)
inbox: Cedric Quennell, Ami 52% sure, "Needs you", no draft, Move offered, drawn for dec7
inbox-conversation-phone: Cedric Quennell, Ami 52% sure, "Needs you", no draft, Move offered, drawn for dec7 (390 px)
inbox: Nell Abara, the Snooze menu open (Later today, Tomorrow morning, Next Monday), drawn for dec7
context-menu-phone: Nell Abara, the Snooze sheet (Later today, Tomorrow morning, Next Monday), drawn for dec7 (390 px)
inbox: Billing, the Snoozed filter, one row "Snoozed until tomorrow, 9:00 AM", drawn for dec7
inbox-list-phone: Billing, the Snoozed filter, one row "Snoozed until tomorrow, 9:00 AM", drawn for dec7 (390 px)
inbox: Nell Abara, the Move menu open, listing the other pigeonholes, drawn for dec7
context-menu-phone: Nell Abara, the Move sheet, listing the other pigeonholes, drawn for dec7 (390 px)
inbox: Find, "charged" typed, Nell Abara's conversation found, drawn for dec7
inbox: Find, no match, "No matches", drawn for dec7
inbox: Kind words on the Needs you filter, nothing waiting, drawn for dec7
inbox-list-phone: Kind words on the Needs you filter, nothing waiting, drawn for dec7 (390 px)
inbox: Ami paused, Nell Abara's conversation with no draft, the composer still works, drawn for dec7
inbox-conversation-phone: Ami paused, Nell Abara's conversation with no draft, the composer still works, drawn for dec7 (390 px)
inbox: a done conversation, "Marked done" and Reopen, from the Done filter
inbox: a done conversation, "Marked done" and Reopen, from the Done filter (390 px)
page-menu-phone: the Pages sheet (390 px)
bottom-menu-phone: the Menu sheet (390 px)
find-phone: the Find sheet, empty (390 px)
find-phone: "charged" typed, the matches (390 px)
find-phone: no match, "No matches" (390 px)
inbox: Fledgling, 16 conversations left this month (drawn for billing)
inbox: Fledgling, 16 conversations left this month (drawn for billing) (390 px)
inbox: Fledgling, this month's 100 conversations used (drawn for billing)
inbox: the last payment didn't go through (drawn for billing)
inbox: the last payment didn't go through (drawn for billing) (390 px)
inbox: Kwame's view, the team over Fledgling's 2 seats (drawn for billing)
inbox: Kwame's view, the team over Fledgling's 2 seats (drawn for billing) (390 px)
inbox: the Flock trial ends in 3 days without a card, "Add a card", drawn for dec7
inbox-list-phone: the Flock trial ends in 3 days without a card, "Add a card", drawn for dec7 (390 px)
app-not-found: signed in, "That page isn't here" with Back to the inbox, drawn for dec7
app-not-found-phone: signed in, "That page isn't here" with Back to the inbox, drawn for dec7 (390 px)
app-error: "Something went wrong on our side", Refresh, drawn for dec7
app-error-phone: "Something went wrong on our side", Refresh, drawn for dec7 (390 px)
inbox-list-phone: Fledgling, this month's 100 conversations used (390 px, drawn for billing)
Skip to content
Pages
Back to Billing
I was charged twice this month
Billing
Sorted by Ami, 98% sure
Assigned to Wren
Done
Snooze
Move
Nell Abara at Fieldnote Studio
10:31 AM via Gmail
Hi, I just looked at our card statement and Bird Seed charged us twice on November 3rd. Same amount both times. Can you check and refund one of them? Thanks!
WHAT AMI CHECKED
Stripe
Two charges of $58.00 on Nov 3. The second is a retry of a payment that had already succeeded.
Notion
Refund policy page: duplicate charges are refunded in full, no approval needed under $200.
History
No earlier billing problems. Customer since March 2025.
Ami's draft
Billing is set to Ask first
Hi Nell, you're right, and I'm sorry about that. A payment retry on November 3rd charged your card a second time even though the first had gone through. I've refunded the duplicate $58.00, and it should reach your card in 3 to 5 business days. Nothing else on your account has changed.
Also refund $58.00 in Stripe when this sends
Edit draft
Take it from here
NA
Nell Abara
Fieldnote Studio
nell.abara@fieldnote.example
Plan
Studio, 2 seats
Customer since
Mar 2025
Conversations
4
Last rating
Great
CONNECTED
Stripe customer
2 charges this month
Slack channel
#fieldnote-studio
EARLIER
How do I invite a teammate?
Answered by Ami, Oct 12
Dark mode, please
In a flock of 9, Sep 30
Approve and send
Find
conversations, messages, pages
Menu
Move to
Bug
How-to
Feature request
Urgent
Needs a human
Kind words
Shooed
```

## Screens: Emails

### email-ami-reply

*screen.* 



Root classes: `em-page em-page--plain`.

Built from: Email page.

**Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7** (`emails.html#email-ami-reply`, 1440×1000)

```text
What people receive. The first state is saved from the live app at 0c4728db; the rest are drawn for dec7. One state shows at a time:
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template (390 px)
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7 (390 px)
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7 (390 px)
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7 (390 px)
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7 (390 px)
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7 (390 px)
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7 (390 px)
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7 (390 px)
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7 (390 px)
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7 (390 px)
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7 (390 px)
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7 (390 px)
Re: I was charged twice this month
From
Ami at Bird Seed <support@birdseed.example>
To
Nell Abara <nell.abara@fieldnote.example>
Sent
Today, 10:42 AM
Hi Nell, you're right, and I'm sorry about that. A payment retry on November 3rd charged your card a second time even though the first had gone through. I've refunded the duplicate $58.00, and it should reach your card in 3 to 5 business days. Nothing else on your account has changed.
Written by Ami, Bird Seed's AI agent. Reply to this email and a person on our team will read it.
Nell Abara
Today, 10:31 AM
Hi, I just looked at our card statement and Bird Seed charged us twice on November 3rd. Same amount both times. Can you check and refund one of them? Thanks!
```

**Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7 (390 px)** (`emails.html#email-ami-reply-phone`, 390×844)

```text
What people receive. The first state is saved from the live app at 0c4728db; the rest are drawn for dec7. One state shows at a time:
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template (390 px)
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7 (390 px)
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7 (390 px)
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7 (390 px)
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7 (390 px)
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7 (390 px)
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7 (390 px)
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7 (390 px)
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7 (390 px)
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7 (390 px)
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7 (390 px)
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7 (390 px)
Re: I was charged twice this month
From
Ami at Bird Seed <support@birdseed.example>
To
Nell Abara <nell.abara@fieldnote.example>
Sent
Today, 10:42 AM
Hi Nell, you're right, and I'm sorry about that. A payment retry on November 3rd charged your card a second time even though the first had gone through. I've refunded the duplicate $58.00, and it should reach your card in 3 to 5 business days. Nothing else on your account has changed.
Written by Ami, Bird Seed's AI agent. Reply to this email and a person on our team will read it.
Nell Abara
Today, 10:31 AM
Hi, I just looked at our card statement and Bird Seed charged us twice on November 3rd. Same amount both times. Can you check and refund one of them? Thanks!
```

### email-chat-reply

*screen.* 



Root classes: `em-page em-page--plain`.

Built from: Email page.

**Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7** (`emails.html#email-chat-reply`, 1440×1000)

```text
What people receive. The first state is saved from the live app at 0c4728db; the rest are drawn for dec7. One state shows at a time:
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template (390 px)
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7 (390 px)
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7 (390 px)
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7 (390 px)
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7 (390 px)
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7 (390 px)
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7 (390 px)
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7 (390 px)
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7 (390 px)
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7 (390 px)
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7 (390 px)
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7 (390 px)
Your chat with Bird Seed
From
Wren Castellanos at Bird Seed <support@birdseed.example>
To
Tunde Afolabi <tunde.afolabi@example.com>
Sent
Thursday, 4:12 PM
Hi Tunde,
You asked in the chat on our help page why the CSV download does nothing in Safari 17. Sorry about that. Exports fail in Safari right now, and a fix is in review. Chrome and Firefox work in the meantime.
We'll write to you here the moment the fix is live.
Wren
Head of customers, Bird Seed
You left this address in the chat on Bird Seed's help page, so the answer came here. Reply to this email to keep talking.
Your chat with Bird Seed
Thursday, 3:48 PM
Tunde Afolabi: CSV download does nothing in Safari 17.
```

**Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7 (390 px)** (`emails.html#email-chat-reply-phone`, 390×844)

```text
What people receive. The first state is saved from the live app at 0c4728db; the rest are drawn for dec7. One state shows at a time:
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template (390 px)
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7 (390 px)
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7 (390 px)
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7 (390 px)
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7 (390 px)
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7 (390 px)
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7 (390 px)
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7 (390 px)
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7 (390 px)
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7 (390 px)
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7 (390 px)
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7 (390 px)
Your chat with Bird Seed
From
Wren Castellanos at Bird Seed <support@birdseed.example>
To
Tunde Afolabi <tunde.afolabi@example.com>
Sent
Thursday, 4:12 PM
Hi Tunde,
You asked in the chat on our help page why the CSV download does nothing in Safari 17. Sorry about that. Exports fail in Safari right now, and a fix is in review. Chrome and Firefox work in the meantime.
We'll write to you here the moment the fix is live.
Wren
Head of customers, Bird Seed
You left this address in the chat on Bird Seed's help page, so the answer came here. Reply to this email to keep talking.
Your chat with Bird Seed
Thursday, 3:48 PM
Tunde Afolabi: CSV download does nothing in Safari 17.
```

### email-flock-update

*screen.* 



Root classes: `em-page em-page--plain`.

Built from: Email page.

**Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for de** (`emails.html#email-flock-update`, 1440×1000)

```text
What people receive. The first state is saved from the live app at 0c4728db; the rest are drawn for dec7. One state shows at a time:
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template (390 px)
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7 (390 px)
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7 (390 px)
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7 (390 px)
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7 (390 px)
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7 (390 px)
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7 (390 px)
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7 (390 px)
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7 (390 px)
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7 (390 px)
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7 (390 px)
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7 (390 px)
Re: Export button does nothing??
From
Wren Castellanos at Bird Seed <support@birdseed.example>
To
Nell Abara <nell.abara@fieldnote.example>
Sent
Tuesday, 11:30 AM
Hi Nell,
Thanks for flagging this. We've confirmed exports fail in Safari and a fix is underway. Chrome and Firefox work in the meantime.
Wren
Head of customers, Bird Seed
You're getting this because you wrote to us about this on Monday. Reply to this email and a person on our team will read it.
Nell Abara
Monday, 2:05 PM
Export button does nothing??
```

**Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for de** (`emails.html#email-flock-update-phone`, 390×844)

```text
What people receive. The first state is saved from the live app at 0c4728db; the rest are drawn for dec7. One state shows at a time:
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template (390 px)
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7 (390 px)
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7 (390 px)
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7 (390 px)
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7 (390 px)
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7 (390 px)
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7 (390 px)
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7 (390 px)
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7 (390 px)
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7 (390 px)
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7 (390 px)
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7 (390 px)
Re: Export button does nothing??
From
Wren Castellanos at Bird Seed <support@birdseed.example>
To
Nell Abara <nell.abara@fieldnote.example>
Sent
Tuesday, 11:30 AM
Hi Nell,
Thanks for flagging this. We've confirmed exports fail in Safari and a fix is underway. Chrome and Firefox work in the meantime.
Wren
Head of customers, Bird Seed
You're getting this because you wrote to us about this on Monday. Reply to this email and a person on our team will read it.
Nell Abara
Monday, 2:05 PM
Export button does nothing??
```

### email-holding-reply

*screen.* 



Root classes: `em-page em-page--plain`.

Built from: Email page.

**Viktor Elmgren gets the holding reply naming Wren, drawn for dec7** (`emails.html#email-holding-reply`, 1440×1000)

```text
What people receive. The first state is saved from the live app at 0c4728db; the rest are drawn for dec7. One state shows at a time:
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template (390 px)
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7 (390 px)
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7 (390 px)
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7 (390 px)
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7 (390 px)
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7 (390 px)
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7 (390 px)
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7 (390 px)
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7 (390 px)
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7 (390 px)
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7 (390 px)
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7 (390 px)
Re: Changing our renewal terms
From
Ami at Bird Seed <support@birdseed.example>
To
Viktor Elmgren <viktor.elmgren@tidewater.example>
Sent
Today, 10:06 AM
Hi Viktor, thanks for raising this ahead of the renewal. Contract terms are handled personally by our team, so I've passed this to Wren with everything you've said. You'll hear from her today.
Written by Ami, Bird Seed's AI agent. Reply to this email and a person on our team will read it.
Viktor Elmgren
Today, 10:05 AM
Hi, our renewal is coming up on December 1st. Before we sign again we'd like to talk about a two-year term, and whether the contract can include a clause about where our data is stored. Who should I speak to?
```

**Viktor Elmgren gets the holding reply naming Wren, drawn for dec7 (390 px)** (`emails.html#email-holding-reply-phone`, 390×844)

```text
What people receive. The first state is saved from the live app at 0c4728db; the rest are drawn for dec7. One state shows at a time:
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template (390 px)
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7 (390 px)
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7 (390 px)
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7 (390 px)
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7 (390 px)
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7 (390 px)
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7 (390 px)
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7 (390 px)
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7 (390 px)
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7 (390 px)
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7 (390 px)
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7 (390 px)
Re: Changing our renewal terms
From
Ami at Bird Seed <support@birdseed.example>
To
Viktor Elmgren <viktor.elmgren@tidewater.example>
Sent
Today, 10:06 AM
Hi Viktor, thanks for raising this ahead of the renewal. Contract terms are handled personally by our team, so I've passed this to Wren with everything you've said. You'll hear from her today.
Written by Ami, Bird Seed's AI agent. Reply to this email and a person on our team will read it.
Viktor Elmgren
Today, 10:05 AM
Hi, our renewal is coming up on December 1st. Before we sign again we'd like to talk about a two-year term, and whether the contract can include a clause about where our data is stored. Who should I speak to?
```

### email-invite

*screen.* 



Root classes: `em-page`.

Built from: Email page.

**Wren invites new@birdseed.example to Bird Seed, drawn for dec7** (`emails.html#email-invite`, 1440×1000)

```text
What people receive. The first state is saved from the live app at 0c4728db; the rest are drawn for dec7. One state shows at a time:
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template (390 px)
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7 (390 px)
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7 (390 px)
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7 (390 px)
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7 (390 px)
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7 (390 px)
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7 (390 px)
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7 (390 px)
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7 (390 px)
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7 (390 px)
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7 (390 px)
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7 (390 px)
Wren Castellanos invited you to Bird Seed on Pigeon
From
Pigeon <hello@trypigeon.app>
To
new@birdseed.example
Sent
Today, 11:20 AM
pigeon
Join Bird Seed on Pigeon
Wren Castellanos, Head of customers at Bird Seed, invited you to answer Bird Seed's customers with the team.
Press the button and you're in. There's nothing to set up.
Join Bird Seed
If you weren't expecting this, ignore it. Nothing happens until you press the button.
Pigeon, the shared support inbox Bird Seed uses. You get this email because Wren Castellanos invited you.
```

**Wren invites new@birdseed.example to Bird Seed, drawn for dec7 (390 px)** (`emails.html#email-invite-phone`, 390×844)

```text
What people receive. The first state is saved from the live app at 0c4728db; the rest are drawn for dec7. One state shows at a time:
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template (390 px)
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7 (390 px)
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7 (390 px)
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7 (390 px)
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7 (390 px)
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7 (390 px)
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7 (390 px)
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7 (390 px)
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7 (390 px)
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7 (390 px)
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7 (390 px)
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7 (390 px)
Wren Castellanos invited you to Bird Seed on Pigeon
From
Pigeon <hello@trypigeon.app>
To
new@birdseed.example
Sent
Today, 11:20 AM
pigeon
Join Bird Seed on Pigeon
Wren Castellanos, Head of customers at Bird Seed, invited you to answer Bird Seed's customers with the team.
Press the button and you're in. There's nothing to set up.
Join Bird Seed
If you weren't expecting this, ignore it. Nothing happens until you press the button.
Pigeon, the shared support inbox Bird Seed uses. You get this email because Wren Castellanos invited you.
```

### email-payment-failed

*screen.* 



Root classes: `em-page`.

Built from: Email page.

**"Your last payment didn't go through.", to Wren, drawn for dec7** (`emails.html#email-payment-failed`, 1440×1000)

```text
What people receive. The first state is saved from the live app at 0c4728db; the rest are drawn for dec7. One state shows at a time:
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template (390 px)
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7 (390 px)
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7 (390 px)
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7 (390 px)
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7 (390 px)
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7 (390 px)
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7 (390 px)
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7 (390 px)
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7 (390 px)
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7 (390 px)
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7 (390 px)
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7 (390 px)
Your last payment didn't go through.
From
Pigeon <hello@trypigeon.app>
To
wren.castellanos@birdseed.example
Sent
November 18, 9:00 AM
pigeon
Your last payment didn't go through.
We couldn't take $145.00 for Bird Seed's Flock plan from the Visa ending 4242 on November 18.
Pigeon keeps working while we try the payment again for 14 days, until December 2. The next try is on November 25.
Update the card and we'll try again straight away. If it still hasn't gone through by December 2, Bird Seed moves to Fledgling. Nothing is deleted.
Update card
Pigeon, the shared support inbox for Bird Seed. You get this email because you're on Bird Seed's team.
```

**"Your last payment didn't go through.", to Wren, drawn for dec7 (390 px)** (`emails.html#email-payment-failed-phone`, 390×844)

```text
What people receive. The first state is saved from the live app at 0c4728db; the rest are drawn for dec7. One state shows at a time:
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template (390 px)
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7 (390 px)
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7 (390 px)
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7 (390 px)
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7 (390 px)
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7 (390 px)
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7 (390 px)
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7 (390 px)
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7 (390 px)
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7 (390 px)
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7 (390 px)
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7 (390 px)
Your last payment didn't go through.
From
Pigeon <hello@trypigeon.app>
To
wren.castellanos@birdseed.example
Sent
November 18, 9:00 AM
pigeon
Your last payment didn't go through.
We couldn't take $145.00 for Bird Seed's Flock plan from the Visa ending 4242 on November 18.
Pigeon keeps working while we try the payment again for 14 days, until December 2. The next try is on November 25.
Update the card and we'll try again straight away. If it still hasn't gone through by December 2, Bird Seed moves to Fledgling. Nothing is deleted.
Update card
Pigeon, the shared support inbox for Bird Seed. You get this email because you're on Bird Seed's team.
```

### email-person-reply

*screen.* 



Root classes: `em-page em-page--plain`.

Built from: Email page.

**Wren's reply to Viktor, in the same thread, drawn for dec7** (`emails.html#email-person-reply`, 1440×1000)

```text
What people receive. The first state is saved from the live app at 0c4728db; the rest are drawn for dec7. One state shows at a time:
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template (390 px)
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7 (390 px)
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7 (390 px)
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7 (390 px)
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7 (390 px)
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7 (390 px)
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7 (390 px)
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7 (390 px)
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7 (390 px)
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7 (390 px)
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7 (390 px)
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7 (390 px)
Re: Changing our renewal terms
From
Wren Castellanos at Bird Seed <support@birdseed.example>
To
Viktor Elmgren <viktor.elmgren@tidewater.example>
Sent
Today, 2:15 PM
Hi Viktor,
Wren here. Thanks for raising this before the renewal. I'd be glad to talk through a two-year term and where your data is stored.
Could you send a couple of times that suit you for a short call this week?
Wren
Head of customers, Bird Seed
Ami at Bird Seed
Today, 10:06 AM
Hi Viktor, thanks for raising this ahead of the renewal. Contract terms are handled personally by our team, so I've passed this to Wren with everything you've said. You'll hear from her today.
Viktor Elmgren
Today, 10:05 AM
Hi, our renewal is coming up on December 1st. Before we sign again we'd like to talk about a two-year term, and whether the contract can include a clause about where our data is stored. Who should I speak to?
```

**Wren's reply to Viktor, in the same thread, drawn for dec7 (390 px)** (`emails.html#email-person-reply-phone`, 390×844)

```text
What people receive. The first state is saved from the live app at 0c4728db; the rest are drawn for dec7. One state shows at a time:
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template (390 px)
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7 (390 px)
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7 (390 px)
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7 (390 px)
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7 (390 px)
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7 (390 px)
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7 (390 px)
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7 (390 px)
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7 (390 px)
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7 (390 px)
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7 (390 px)
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7 (390 px)
Re: Changing our renewal terms
From
Wren Castellanos at Bird Seed <support@birdseed.example>
To
Viktor Elmgren <viktor.elmgren@tidewater.example>
Sent
Today, 2:15 PM
Hi Viktor,
Wren here. Thanks for raising this before the renewal. I'd be glad to talk through a two-year term and where your data is stored.
Could you send a couple of times that suit you for a short call this week?
Wren
Head of customers, Bird Seed
Ami at Bird Seed
Today, 10:06 AM
Hi Viktor, thanks for raising this ahead of the renewal. Contract terms are handled personally by our team, so I've passed this to Wren with everything you've said. You'll hear from her today.
Viktor Elmgren
Today, 10:05 AM
Hi, our renewal is coming up on December 1st. Before we sign again we'd like to talk about a two-year term, and whether the contract can include a clause about where our data is stored. Who should I speak to?
```

### email-receipt

*screen.* 



Root classes: `em-page`.

Built from: Email page.

**the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7** (`emails.html#email-receipt`, 1440×1000)

```text
What people receive. The first state is saved from the live app at 0c4728db; the rest are drawn for dec7. One state shows at a time:
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template (390 px)
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7 (390 px)
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7 (390 px)
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7 (390 px)
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7 (390 px)
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7 (390 px)
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7 (390 px)
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7 (390 px)
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7 (390 px)
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7 (390 px)
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7 (390 px)
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7 (390 px)
Your Pigeon receipt for November 18
From
Pigeon <hello@trypigeon.app>
To
wren.castellanos@birdseed.example
Sent
November 18, 9:00 AM
pigeon
Paid
Receipt for November 18
Thanks. Here is the receipt for Bird Seed's Flock plan.
Date
November 18
Workspace
Bird Seed
Plan
Flock, 5 seats
Each seat
$29.00 a month
Paid with
Visa ending 4242
Status
Paid
Total
$145.00
Download receipt
Every receipt is also in Billing. The next payment is $145.00 on December 18.
Pigeon, the shared support inbox for Bird Seed. You get this email because you manage Bird Seed's billing.
```

**the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7 (390 px)** (`emails.html#email-receipt-phone`, 390×844)

```text
What people receive. The first state is saved from the live app at 0c4728db; the rest are drawn for dec7. One state shows at a time:
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template (390 px)
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7 (390 px)
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7 (390 px)
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7 (390 px)
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7 (390 px)
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7 (390 px)
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7 (390 px)
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7 (390 px)
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7 (390 px)
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7 (390 px)
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7 (390 px)
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7 (390 px)
Your Pigeon receipt for November 18
From
Pigeon <hello@trypigeon.app>
To
wren.castellanos@birdseed.example
Sent
November 18, 9:00 AM
pigeon
Paid
Receipt for November 18
Thanks. Here is the receipt for Bird Seed's Flock plan.
Date
November 18
Workspace
Bird Seed
Plan
Flock, 5 seats
Each seat
$29.00 a month
Paid with
Visa ending 4242
Status
Paid
Total
$145.00
Download receipt
Every receipt is also in Billing. The next payment is $145.00 on December 18.
Pigeon, the shared support inbox for Bird Seed. You get this email because you manage Bird Seed's billing.
```

### email-sign-in

*screen.* 



Root classes: `em-page`.

Built from: Email page.

**"Your sign-in link for Pigeon", to Wren, drawn for dec7** (`emails.html#email-sign-in`, 1440×1000)

```text
What people receive. The first state is saved from the live app at 0c4728db; the rest are drawn for dec7. One state shows at a time:
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template (390 px)
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7 (390 px)
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7 (390 px)
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7 (390 px)
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7 (390 px)
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7 (390 px)
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7 (390 px)
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7 (390 px)
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7 (390 px)
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7 (390 px)
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7 (390 px)
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7 (390 px)
Your sign-in link for Pigeon
From
Pigeon <hello@trypigeon.app>
To
wren.castellanos@birdseed.example
Sent
Today, 9:02 AM
pigeon
Your sign-in link for Pigeon
Press the button to sign in to Pigeon as wren.castellanos@birdseed.example.
Sign in to Pigeon
The link works once, for 15 minutes.
If you didn't ask for this, ignore it.
Pigeon, the shared support inbox for Bird Seed. You get this email because you're on Bird Seed's team.
```

**"Your sign-in link for Pigeon", to Wren, drawn for dec7 (390 px)** (`emails.html#email-sign-in-phone`, 390×844)

```text
What people receive. The first state is saved from the live app at 0c4728db; the rest are drawn for dec7. One state shows at a time:
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template (390 px)
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7 (390 px)
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7 (390 px)
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7 (390 px)
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7 (390 px)
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7 (390 px)
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7 (390 px)
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7 (390 px)
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7 (390 px)
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7 (390 px)
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7 (390 px)
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7 (390 px)
Your sign-in link for Pigeon
From
Pigeon <hello@trypigeon.app>
To
wren.castellanos@birdseed.example
Sent
Today, 9:02 AM
pigeon
Your sign-in link for Pigeon
Press the button to sign in to Pigeon as wren.castellanos@birdseed.example.
Sign in to Pigeon
The link works once, for 15 minutes.
If you didn't ask for this, ignore it.
Pigeon, the shared support inbox for Bird Seed. You get this email because you're on Bird Seed's team.
```

### email-trial-ending

*screen.* 



Root classes: `em-page`.

Built from: Email page.

**to Wren, three days before the Flock trial ends with no card, drawn for dec7** (`emails.html#email-trial-ending`, 1440×1000)

```text
What people receive. The first state is saved from the live app at 0c4728db; the rest are drawn for dec7. One state shows at a time:
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template (390 px)
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7 (390 px)
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7 (390 px)
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7 (390 px)
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7 (390 px)
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7 (390 px)
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7 (390 px)
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7 (390 px)
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7 (390 px)
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7 (390 px)
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7 (390 px)
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7 (390 px)
Your Flock trial ends on December 1
From
Pigeon <hello@trypigeon.app>
To
wren.castellanos@birdseed.example
Sent
November 28, 9:00 AM
pigeon
Your Flock trial ends on December 1
Bird Seed's Flock trial ends in three days, on December 1, and there's no card on file yet.
Add a card to keep Flock: $145.00 a month for 5 seats, with the first payment on December 1. Nothing is charged before then.
If no card is added, Bird Seed goes back to Fledgling on December 1. Nothing is deleted and no message is lost. Everyone can still read everything, and two seats can reply: you and the person who joined first.
Add a card
Pigeon, the shared support inbox for Bird Seed. You get this email because you're on Bird Seed's team.
```

**to Wren, three days before the Flock trial ends with no card, drawn for dec7 (390 px)** (`emails.html#email-trial-ending-phone`, 390×844)

```text
What people receive. The first state is saved from the live app at 0c4728db; the rest are drawn for dec7. One state shows at a time:
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template (390 px)
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7 (390 px)
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7 (390 px)
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7 (390 px)
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7 (390 px)
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7 (390 px)
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7 (390 px)
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7 (390 px)
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7 (390 px)
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7 (390 px)
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7 (390 px)
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7 (390 px)
Your Flock trial ends on December 1
From
Pigeon <hello@trypigeon.app>
To
wren.castellanos@birdseed.example
Sent
November 28, 9:00 AM
pigeon
Your Flock trial ends on December 1
Bird Seed's Flock trial ends in three days, on December 1, and there's no card on file yet.
Add a card to keep Flock: $145.00 a month for 5 seats, with the first payment on December 1. Nothing is charged before then.
If no card is added, Bird Seed goes back to Fledgling on December 1. Nothing is deleted and no message is lost. Everyone can still read everything, and two seats can reply: you and the person who joined first.
Add a card
Pigeon, the shared support inbox for Bird Seed. You get this email because you're on Bird Seed's team.
```

### return-flight-email

*screen.* 



Root classes: `em-page pg-shell`.

Built from: Email page.

**the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live templ** (`emails.html#return-flight-email`, 1440×1000)

```text
What people receive. The first state is saved from the live app at 0c4728db; the rest are drawn for dec7. One state shows at a time:
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template (390 px)
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7 (390 px)
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7 (390 px)
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7 (390 px)
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7 (390 px)
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7 (390 px)
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7 (390 px)
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7 (390 px)
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7 (390 px)
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7 (390 px)
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7 (390 px)
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7 (390 px)
Hi Dalia,
You told us your invoices had no VAT number. The fix is live, and your next invoice will include it.
Thanks for telling us.
Written by Ami, Bird Seed's AI agent, and sent because you wrote to us about this on Oct 22. Reply to this email and a person on our team will read it.
```

**the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live templ** (`emails.html#return-flight-email-phone`, 390×844)

```text
What people receive. The first state is saved from the live app at 0c4728db; the rest are drawn for dec7. One state shows at a time:
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template (390 px)
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7 (390 px)
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7 (390 px)
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7 (390 px)
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7 (390 px)
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7 (390 px)
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7 (390 px)
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7 (390 px)
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7 (390 px)
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7 (390 px)
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7 (390 px)
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7 (390 px)
Hi Dalia,
You told us your invoices had no VAT number. The fix is live, and your next invoice will include it.
Thanks for telling us.
Written by Ami, Bird Seed's AI agent, and sent because you wrote to us about this on Oct 22. Reply to this email and a person on our team will read it.
```

**the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live templ** (`flock.html#return-flight-email`, 1440×1000)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
flocks-list: /flocks
flocks-list: /flocks, the hunch dismissed with "Not related", drawn for dec7
flocks-list: /flocks, "Make it a flock" made "Can't paste images into invoices", drawn for dec7
flocks-list: /flocks (390 px)
flocks-list: /flocks, the hunch dismissed with "Not related", drawn for dec7 (390 px)
flocks-list: /flocks, "Make it a flock" made "Can't paste images into invoices", drawn for dec7 (390 px)
flock: "Export to CSV fails on Safari", in the air, Return flight armed
flock: "Export to CSV fails on Safari", Return flight switched off, drawn for dec7
flock: "Export to CSV fails on Safari", "Write an update to all 41" open with the preview, drawn for dec7
flock: "Export to CSV fails on Safari", "Update sent to 41 people.", drawn for dec7
flock: "Export to CSV fails on Safari", in the air, Return flight armed (390 px)
flock: "Export to CSV fails on Safari", Return flight switched off, drawn for dec7 (390 px)
flock: "Export to CSV fails on Safari", "Write an update to all 41" open with the preview, drawn for dec7 (390 px)
flock: "Export to CSV fails on Safari", "Update sent to 41 people.", drawn for dec7 (390 px)
flock: "Dark mode, please", no linked issue
flock: "Dark mode, please", no linked issue (390 px)
flock-link-issue: the "Link an issue" dialog
flock-link-issue: the "Link an issue" dialog refusing an issue number GitHub does not know, drawn for dec7
flock-link-issue: the "Link an issue" dialog (390 px)
flock-link-issue: the "Link an issue" dialog refusing an issue number GitHub does not know, drawn for dec7 (390 px)
flock: Return flight, "Invoices missing the VAT number", landed, all told
flock: Return flight, "Invoices missing the VAT number", landed, 3 of 14 notes not delivered, drawn for dec7
flock: Return flight, "Invoices missing the VAT number", landed, all told (390 px)
flock: Return flight, "Invoices missing the VAT number", landed, 3 of 14 notes not delivered, drawn for dec7 (390 px)
flock: "Slack notifications arriving twice", landed and told by hand
flock: "Slack notifications arriving twice", landed and told by hand (390 px)
feedback-list: /feedback, a live screen with no pigeon-2 id
feedback-list: /feedback, three notes from the team, newest first, drawn for dec7
feedback-new: the "New note" dialog, drawn for dec7
feedback-list: /feedback after "Send note", the new note on top as Received, drawn for dec7
feedback-list: /feedback, a live screen with no pigeon-2 id (390 px)
feedback-list: /feedback, three notes from the team, newest first, drawn for dec7 (390 px)
feedback-new: the "New note" dialog, drawn for dec7 (390 px)
feedback-list: /feedback after "Send note", the new note on top as Received, drawn for dec7 (390 px)
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template (390 px)
Hi Dalia,
You told us your invoices had no VAT number. The fix is live, and your next invoice will include it.
Thanks for telling us.
Written by Ami, Bird Seed's AI agent, and sent because you wrote to us about this on Oct 22. Reply to this email and a person on our team will read it.
```

**the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live templ** (`flock.html#return-flight-email-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
flocks-list: /flocks
flocks-list: /flocks, the hunch dismissed with "Not related", drawn for dec7
flocks-list: /flocks, "Make it a flock" made "Can't paste images into invoices", drawn for dec7
flocks-list: /flocks (390 px)
flocks-list: /flocks, the hunch dismissed with "Not related", drawn for dec7 (390 px)
flocks-list: /flocks, "Make it a flock" made "Can't paste images into invoices", drawn for dec7 (390 px)
flock: "Export to CSV fails on Safari", in the air, Return flight armed
flock: "Export to CSV fails on Safari", Return flight switched off, drawn for dec7
flock: "Export to CSV fails on Safari", "Write an update to all 41" open with the preview, drawn for dec7
flock: "Export to CSV fails on Safari", "Update sent to 41 people.", drawn for dec7
flock: "Export to CSV fails on Safari", in the air, Return flight armed (390 px)
flock: "Export to CSV fails on Safari", Return flight switched off, drawn for dec7 (390 px)
flock: "Export to CSV fails on Safari", "Write an update to all 41" open with the preview, drawn for dec7 (390 px)
flock: "Export to CSV fails on Safari", "Update sent to 41 people.", drawn for dec7 (390 px)
flock: "Dark mode, please", no linked issue
flock: "Dark mode, please", no linked issue (390 px)
flock-link-issue: the "Link an issue" dialog
flock-link-issue: the "Link an issue" dialog refusing an issue number GitHub does not know, drawn for dec7
flock-link-issue: the "Link an issue" dialog (390 px)
flock-link-issue: the "Link an issue" dialog refusing an issue number GitHub does not know, drawn for dec7 (390 px)
flock: Return flight, "Invoices missing the VAT number", landed, all told
flock: Return flight, "Invoices missing the VAT number", landed, 3 of 14 notes not delivered, drawn for dec7
flock: Return flight, "Invoices missing the VAT number", landed, all told (390 px)
flock: Return flight, "Invoices missing the VAT number", landed, 3 of 14 notes not delivered, drawn for dec7 (390 px)
flock: "Slack notifications arriving twice", landed and told by hand
flock: "Slack notifications arriving twice", landed and told by hand (390 px)
feedback-list: /feedback, a live screen with no pigeon-2 id
feedback-list: /feedback, three notes from the team, newest first, drawn for dec7
feedback-new: the "New note" dialog, drawn for dec7
feedback-list: /feedback after "Send note", the new note on top as Received, drawn for dec7
feedback-list: /feedback, a live screen with no pigeon-2 id (390 px)
feedback-list: /feedback, three notes from the team, newest first, drawn for dec7 (390 px)
feedback-new: the "New note" dialog, drawn for dec7 (390 px)
feedback-list: /feedback after "Send note", the new note on top as Received, drawn for dec7 (390 px)
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template (390 px)
Hi Dalia,
You told us your invoices had no VAT number. The fix is live, and your next invoice will include it.
Thanks for telling us.
Written by Ami, Bird Seed's AI agent, and sent because you wrote to us about this on Oct 22. Reply to this email and a person on our team will read it.
```

### slack-reply

*screen.* 



Root classes: `em-chat`.

Built from: Email page.

**#fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7** (`emails.html#slack-reply`, 1440×1000)

```text
What people receive. The first state is saved from the live app at 0c4728db; the rest are drawn for dec7. One state shows at a time:
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template (390 px)
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7 (390 px)
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7 (390 px)
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7 (390 px)
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7 (390 px)
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7 (390 px)
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7 (390 px)
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7 (390 px)
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7 (390 px)
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7 (390 px)
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7 (390 px)
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7 (390 px)
# fieldnote-studio
Shared between Fieldnote Studio and Bird Seed
Thread
NA
Nell Abara
Fieldnote Studio
Oct 12, 9:40 AM
How do I invite a teammate?
1 reply
BS
Ami at Bird Seed
App
Oct 12, 9:41 AM
Hi Nell, open Team in Bird Seed, press Invite and type your teammate's email address. They get an email and join Fieldnote Studio with one click.
Written by Ami, Bird Seed's AI agent. Reply in this thread and a person on our team will read it.
```

**#fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7 (390 ** (`emails.html#slack-reply-phone`, 390×844)

```text
What people receive. The first state is saved from the live app at 0c4728db; the rest are drawn for dec7. One state shows at a time:
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template (390 px)
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7
email-sign-in: "Your sign-in link for Pigeon", to Wren, drawn for dec7 (390 px)
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7
email-invite: Wren invites new@birdseed.example to Bird Seed, drawn for dec7 (390 px)
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7
email-trial-ending: to Wren, three days before the Flock trial ends with no card, drawn for dec7 (390 px)
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7
email-payment-failed: "Your last payment didn't go through.", to Wren, drawn for dec7 (390 px)
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7
email-receipt: the November 18 receipt, Flock, 5 seats, $145.00, to Wren, drawn for dec7 (390 px)
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7
email-ami-reply: Nell Abara gets Ami's reply in "I was charged twice this month", drawn for dec7 (390 px)
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7
email-holding-reply: Viktor Elmgren gets the holding reply naming Wren, drawn for dec7 (390 px)
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7
email-person-reply: Wren's reply to Viktor, in the same thread, drawn for dec7 (390 px)
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7
email-chat-reply: Tunde Afolabi closed the chat, and Wren's answer arrives by email, drawn for dec7 (390 px)
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7
email-flock-update: Nell Abara gets the update sent to the "Export to CSV fails on Safari" flock, drawn for dec7 (390 px)
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7
slack-reply: #fieldnote-studio, Nell's question and the answer in the same thread, drawn for dec7 (390 px)
# fieldnote-studio
Shared between Fieldnote Studio and Bird Seed
Thread
NA
Nell Abara
Fieldnote Studio
Oct 12, 9:40 AM
How do I invite a teammate?
1 reply
BS
Ami at Bird Seed
App
Oct 12, 9:41 AM
Hi Nell, open Team in Bird Seed, press Invite and type your teammate's email address. They get an email and join Fieldnote Studio with one click.
Written by Ami, Bird Seed's AI agent. Reply in this thread and a person on our team will read it.
```

## Screens: Flocks

### feedback-list

*screen.* 



Root classes: `pg-shell`.

Built from: App shell.

**/feedback, a live screen with no pigeon-2 id** (`flock.html#feedback`, 1440×1000)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
flocks-list: /flocks
flocks-list: /flocks, the hunch dismissed with "Not related", drawn for dec7
flocks-list: /flocks, "Make it a flock" made "Can't paste images into invoices", drawn for dec7
flocks-list: /flocks (390 px)
flocks-list: /flocks, the hunch dismissed with "Not related", drawn for dec7 (390 px)
flocks-list: /flocks, "Make it a flock" made "Can't paste images into invoices", drawn for dec7 (390 px)
flock: "Export to CSV fails on Safari", in the air, Return flight armed
flock: "Export to CSV fails on Safari", Return flight switched off, drawn for dec7
flock: "Export to CSV fails on Safari", "Write an update to all 41" open with the preview, drawn for dec7
flock: "Export to CSV fails on Safari", "Update sent to 41 people.", drawn for dec7
flock: "Export to CSV fails on Safari", in the air, Return flight armed (390 px)
flock: "Export to CSV fails on Safari", Return flight switched off, drawn for dec7 (390 px)
flock: "Export to CSV fails on Safari", "Write an update to all 41" open with the preview, drawn for dec7 (390 px)
flock: "Export to CSV fails on Safari", "Update sent to 41 people.", drawn for dec7 (390 px)
flock: "Dark mode, please", no linked issue
flock: "Dark mode, please", no linked issue (390 px)
flock-link-issue: the "Link an issue" dialog
flock-link-issue: the "Link an issue" dialog refusing an issue number GitHub does not know, drawn for dec7
flock-link-issue: the "Link an issue" dialog (390 px)
flock-link-issue: the "Link an issue" dialog refusing an issue number GitHub does not know, drawn for dec7 (390 px)
flock: Return flight, "Invoices missing the VAT number", landed, all told
flock: Return flight, "Invoices missing the VAT number", landed, 3 of 14 notes not delivered, drawn for dec7
flock: Return flight, "Invoices missing the VAT number", landed, all told (390 px)
flock: Return flight, "Invoices missing the VAT number", landed, 3 of 14 notes not delivered, drawn for dec7 (390 px)
flock: "Slack notifications arriving twice", landed and told by hand
flock: "Slack notifications arriving twice", landed and told by hand (390 px)
feedback-list: /feedback, a live screen with no pigeon-2 id
feedback-list: /feedback, three notes from the team, newest first, drawn for dec7
feedback-new: the "New note" dialog, drawn for dec7
feedback-list: /feedback after "Send note", the new note on top as Received, drawn for dec7
feedback-list: /feedback, a live screen with no pigeon-2 id (390 px)
feedback-list: /feedback, three notes from the team, newest first, drawn for dec7 (390 px)
feedback-new: the "New note" dialog, drawn for dec7 (390 px)
feedback-list: /feedback after "Send note", the new note on top as Received, drawn for dec7 (390 px)
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template (390 px)
Skip to content
pigeon
Inbox
61
Flocks
3
Ami
6 drafts
Connectors
6 of 6
PIGEONHOLES
Edit
Bug
12
Billing
7
How-to
23
Feature request
9
Urgent
2
Needs a human
3
Kind words
5
Shooed
64
+
New pigeonhole
Feedback
0
WC
Wren Castellanos
Head of customers
Feedback
Checked a moment ago. It updates by itself.
No feedback yet.
Say what should be different and it shows up here.
New note
```

**/feedback, a live screen with no pigeon-2 id (390 px)** (`flock.html#feedback-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
flocks-list: /flocks
flocks-list: /flocks, the hunch dismissed with "Not related", drawn for dec7
flocks-list: /flocks, "Make it a flock" made "Can't paste images into invoices", drawn for dec7
flocks-list: /flocks (390 px)
flocks-list: /flocks, the hunch dismissed with "Not related", drawn for dec7 (390 px)
flocks-list: /flocks, "Make it a flock" made "Can't paste images into invoices", drawn for dec7 (390 px)
flock: "Export to CSV fails on Safari", in the air, Return flight armed
flock: "Export to CSV fails on Safari", Return flight switched off, drawn for dec7
flock: "Export to CSV fails on Safari", "Write an update to all 41" open with the preview, drawn for dec7
flock: "Export to CSV fails on Safari", "Update sent to 41 people.", drawn for dec7
flock: "Export to CSV fails on Safari", in the air, Return flight armed (390 px)
flock: "Export to CSV fails on Safari", Return flight switched off, drawn for dec7 (390 px)
flock: "Export to CSV fails on Safari", "Write an update to all 41" open with the preview, drawn for dec7 (390 px)
flock: "Export to CSV fails on Safari", "Update sent to 41 people.", drawn for dec7 (390 px)
flock: "Dark mode, please", no linked issue
flock: "Dark mode, please", no linked issue (390 px)
flock-link-issue: the "Link an issue" dialog
flock-link-issue: the "Link an issue" dialog refusing an issue number GitHub does not know, drawn for dec7
flock-link-issue: the "Link an issue" dialog (390 px)
flock-link-issue: the "Link an issue" dialog refusing an issue number GitHub does not know, drawn for dec7 (390 px)
flock: Return flight, "Invoices missing the VAT number", landed, all told
flock: Return flight, "Invoices missing the VAT number", landed, 3 of 14 notes not delivered, drawn for dec7
flock: Return flight, "Invoices missing the VAT number", landed, all told (390 px)
flock: Return flight, "Invoices missing the VAT number", landed, 3 of 14 notes not delivered, drawn for dec7 (390 px)
flock: "Slack notifications arriving twice", landed and told by hand
flock: "Slack notifications arriving twice", landed and told by hand (390 px)
feedback-list: /feedback, a live screen with no pigeon-2 id
feedback-list: /feedback, three notes from the team, newest first, drawn for dec7
feedback-new: the "New note" dialog, drawn for dec7
feedback-list: /feedback after "Send note", the new note on top as Received, drawn for dec7
feedback-list: /feedback, a live screen with no pigeon-2 id (390 px)
feedback-list: /feedback, three notes from the team, newest first, drawn for dec7 (390 px)
feedback-new: the "New note" dialog, drawn for dec7 (390 px)
feedback-list: /feedback after "Send note", the new note on top as Received, drawn for dec7 (390 px)
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template (390 px)
Skip to content
Pages
Feedback
Checked a moment ago. It updates by itself.
No feedback yet.
Say what should be different and it shows up here.
New note
Find
conversations, messages, pages
Menu
```

### feedback-new

*screen.* 



Root classes: `pg-shell`.

Built from: App shell.

**the "New note" dialog, drawn for dec7** (`flock.html#feedback-new`, 1440×1000)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
flocks-list: /flocks
flocks-list: /flocks, the hunch dismissed with "Not related", drawn for dec7
flocks-list: /flocks, "Make it a flock" made "Can't paste images into invoices", drawn for dec7
flocks-list: /flocks (390 px)
flocks-list: /flocks, the hunch dismissed with "Not related", drawn for dec7 (390 px)
flocks-list: /flocks, "Make it a flock" made "Can't paste images into invoices", drawn for dec7 (390 px)
flock: "Export to CSV fails on Safari", in the air, Return flight armed
flock: "Export to CSV fails on Safari", Return flight switched off, drawn for dec7
flock: "Export to CSV fails on Safari", "Write an update to all 41" open with the preview, drawn for dec7
flock: "Export to CSV fails on Safari", "Update sent to 41 people.", drawn for dec7
flock: "Export to CSV fails on Safari", in the air, Return flight armed (390 px)
flock: "Export to CSV fails on Safari", Return flight switched off, drawn for dec7 (390 px)
flock: "Export to CSV fails on Safari", "Write an update to all 41" open with the preview, drawn for dec7 (390 px)
flock: "Export to CSV fails on Safari", "Update sent to 41 people.", drawn for dec7 (390 px)
flock: "Dark mode, please", no linked issue
flock: "Dark mode, please", no linked issue (390 px)
flock-link-issue: the "Link an issue" dialog
flock-link-issue: the "Link an issue" dialog refusing an issue number GitHub does not know, drawn for dec7
flock-link-issue: the "Link an issue" dialog (390 px)
flock-link-issue: the "Link an issue" dialog refusing an issue number GitHub does not know, drawn for dec7 (390 px)
flock: Return flight, "Invoices missing the VAT number", landed, all told
flock: Return flight, "Invoices missing the VAT number", landed, 3 of 14 notes not delivered, drawn for dec7
flock: Return flight, "Invoices missing the VAT number", landed, all told (390 px)
flock: Return flight, "Invoices missing the VAT number", landed, 3 of 14 notes not delivered, drawn for dec7 (390 px)
flock: "Slack notifications arriving twice", landed and told by hand
flock: "Slack notifications arriving twice", landed and told by hand (390 px)
feedback-list: /feedback, a live screen with no pigeon-2 id
feedback-list: /feedback, three notes from the team, newest first, drawn for dec7
feedback-new: the "New note" dialog, drawn for dec7
feedback-list: /feedback after "Send note", the new note on top as Received, drawn for dec7
feedback-list: /feedback, a live screen with no pigeon-2 id (390 px)
feedback-list: /feedback, three notes from the team, newest first, drawn for dec7 (390 px)
feedback-new: the "New note" dialog, drawn for dec7 (390 px)
feedback-list: /feedback after "Send note", the new note on top as Received, drawn for dec7 (390 px)
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template (390 px)
Skip to content
pigeon
Inbox
61
Flocks
3
Ami
6 drafts
Connectors
6 of 6
PIGEONHOLES
Edit
Bug
12
Billing
7
How-to
23
Feature request
9
Urgent
2
Needs a human
3
Kind words
5
Shooed
64
+
New pigeonhole
Feedback
0
WC
Wren Castellanos
Head of customers
Feedback
Checked a moment ago. It updates by itself.
New note
Let us snooze a whole flock, not just one conversation.
Kwame Oyelaran, today at 9:40
Received
A way to see which pigeonhole a message moved from would help when Ami re-sorts.
Teo Banks, Dec 3
Planned
The chat launcher covered our own Help button on small phones.
Wren Castellanos, Nov 26
Fixed
New note
Tell the people who make Pigeon what should be different. Your team sees it here too.
Your note
Cancel
Send note
```

**the "New note" dialog, drawn for dec7 (390 px)** (`flock.html#feedback-new-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
flocks-list: /flocks
flocks-list: /flocks, the hunch dismissed with "Not related", drawn for dec7
flocks-list: /flocks, "Make it a flock" made "Can't paste images into invoices", drawn for dec7
flocks-list: /flocks (390 px)
flocks-list: /flocks, the hunch dismissed with "Not related", drawn for dec7 (390 px)
flocks-list: /flocks, "Make it a flock" made "Can't paste images into invoices", drawn for dec7 (390 px)
flock: "Export to CSV fails on Safari", in the air, Return flight armed
flock: "Export to CSV fails on Safari", Return flight switched off, drawn for dec7
flock: "Export to CSV fails on Safari", "Write an update to all 41" open with the preview, drawn for dec7
flock: "Export to CSV fails on Safari", "Update sent to 41 people.", drawn for dec7
flock: "Export to CSV fails on Safari", in the air, Return flight armed (390 px)
flock: "Export to CSV fails on Safari", Return flight switched off, drawn for dec7 (390 px)
flock: "Export to CSV fails on Safari", "Write an update to all 41" open with the preview, drawn for dec7 (390 px)
flock: "Export to CSV fails on Safari", "Update sent to 41 people.", drawn for dec7 (390 px)
flock: "Dark mode, please", no linked issue
flock: "Dark mode, please", no linked issue (390 px)
flock-link-issue: the "Link an issue" dialog
flock-link-issue: the "Link an issue" dialog refusing an issue number GitHub does not know, drawn for dec7
flock-link-issue: the "Link an issue" dialog (390 px)
flock-link-issue: the "Link an issue" dialog refusing an issue number GitHub does not know, drawn for dec7 (390 px)
flock: Return flight, "Invoices missing the VAT number", landed, all told
flock: Return flight, "Invoices missing the VAT number", landed, 3 of 14 notes not delivered, drawn for dec7
flock: Return flight, "Invoices missing the VAT number", landed, all told (390 px)
flock: Return flight, "Invoices missing the VAT number", landed, 3 of 14 notes not delivered, drawn for dec7 (390 px)
flock: "Slack notifications arriving twice", landed and told by hand
flock: "Slack notifications arriving twice", landed and told by hand (390 px)
feedback-list: /feedback, a live screen with no pigeon-2 id
feedback-list: /feedback, three notes from the team, newest first, drawn for dec7
feedback-new: the "New note" dialog, drawn for dec7
feedback-list: /feedback after "Send note", the new note on top as Received, drawn for dec7
feedback-list: /feedback, a live screen with no pigeon-2 id (390 px)
feedback-list: /feedback, three notes from the team, newest first, drawn for dec7 (390 px)
feedback-new: the "New note" dialog, drawn for dec7 (390 px)
feedback-list: /feedback after "Send note", the new note on top as Received, drawn for dec7 (390 px)
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template (390 px)
Skip to content
Pages
Feedback
Checked a moment ago. It updates by itself.
New note
Let us snooze a whole flock, not just one conversation.
Kwame Oyelaran, today at 9:40
Received
A way to see which pigeonhole a message moved from would help when Ami re-sorts.
Teo Banks, Dec 3
Planned
The chat launcher covered our own Help button on small phones.
Wren Castellanos, Nov 26
Fixed
Find
conversations, messages, pages
Menu
New note
Tell the people who make Pigeon what should be different. Your team sees it here too.
Your note
Cancel
Send note
```

### flock

*screen.* 



Root classes: `pg-shell`.

Built from: App shell.

**"Export to CSV fails on Safari", in the air, Return flight armed** (`flock.html#flock`, 1440×1000)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
flocks-list: /flocks
flocks-list: /flocks, the hunch dismissed with "Not related", drawn for dec7
flocks-list: /flocks, "Make it a flock" made "Can't paste images into invoices", drawn for dec7
flocks-list: /flocks (390 px)
flocks-list: /flocks, the hunch dismissed with "Not related", drawn for dec7 (390 px)
flocks-list: /flocks, "Make it a flock" made "Can't paste images into invoices", drawn for dec7 (390 px)
flock: "Export to CSV fails on Safari", in the air, Return flight armed
flock: "Export to CSV fails on Safari", Return flight switched off, drawn for dec7
flock: "Export to CSV fails on Safari", "Write an update to all 41" open with the preview, drawn for dec7
flock: "Export to CSV fails on Safari", "Update sent to 41 people.", drawn for dec7
flock: "Export to CSV fails on Safari", in the air, Return flight armed (390 px)
flock: "Export to CSV fails on Safari", Return flight switched off, drawn for dec7 (390 px)
flock: "Export to CSV fails on Safari", "Write an update to all 41" open with the preview, drawn for dec7 (390 px)
flock: "Export to CSV fails on Safari", "Update sent to 41 people.", drawn for dec7 (390 px)
flock: "Dark mode, please", no linked issue
flock: "Dark mode, please", no linked issue (390 px)
flock-link-issue: the "Link an issue" dialog
flock-link-issue: the "Link an issue" dialog refusing an issue number GitHub does not know, drawn for dec7
flock-link-issue: the "Link an issue" dialog (390 px)
flock-link-issue: the "Link an issue" dialog refusing an issue number GitHub does not know, drawn for dec7 (390 px)
flock: Return flight, "Invoices missing the VAT number", landed, all told
flock: Return flight, "Invoices missing the VAT number", landed, 3 of 14 notes not delivered, drawn for dec7
flock: Return flight, "Invoices missing the VAT number", landed, all told (390 px)
flock: Return flight, "Invoices missing the VAT number", landed, 3 of 14 notes not delivered, drawn for dec7 (390 px)
flock: "Slack notifications arriving twice", landed and told by hand
flock: "Slack notifications arriving twice", landed and told by hand (390 px)
feedback-list: /feedback, a live screen with no pigeon-2 id
feedback-list: /feedback, three notes from the team, newest first, drawn for dec7
feedback-new: the "New note" dialog, drawn for dec7
feedback-list: /feedback after "Send note", the new note on top as Received, drawn for dec7
feedback-list: /feedback, a live screen with no pigeon-2 id (390 px)
feedback-list: /feedback, three notes from the team, newest first, drawn for dec7 (390 px)
feedback-new: the "New note" dialog, drawn for dec7 (390 px)
feedback-list: /feedback after "Send note", the new note on top as Received, drawn for dec7 (390 px)
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template (390 px)
Skip to content
pigeon
Inbox
61
Flocks
3
Ami
6 drafts
Connectors
6 of 6
PIGEONHOLES
Edit
Bug
12
Billing
7
How-to
23
Feature request
9
Urgent
2
Needs a human
3
Kind words
5
Shooed
64
+
New pigeonhole
Ami is working
38 answered alone today. 6 drafts wait for you.
Feedback
0
WC
Wren Castellanos
Head of customers
FLOCKS / BUG
Export to CSV fails on Safari
Started Monday
29 teams
Safari only
Fix in review
41
people
in this flock
Not fixing this
Arrivals this week
Slowing since the holding reply
9
Mon
17
Tue
11
Wed
4
Thu, so far
Who's in the flock
Newest first
Liv Sandvik
Export just spins forever on my MacBook.
Gmail,Thu
Tunde Afolabi
CSV download does nothing in Safari 17.
Chat, Thu
Hana Morikawa
Cannot export since yesterday.
Gmail,Wed
Anders Koll
CSV download broken on my Mac.
Slack, Tue
Nell Abara
Export button does nothing??
Gmail,Mon
Yusuf Rahal
Is exporting down? Need it for a report.
Chat, Mon
Show the other 35
Linked issue
GitHub #212
Reported
Mon. First 3 messages matched by Ami.
Linked
Mon. Issue opened by Wren from the flock.
Fix in review
Wed. GitHub pull request #482, reviewer Ingrid.
Shipped
Not yet.
Return flight
Armed. The moment #212 ships, all 41 people get a personal note. Nobody has to remember.
PREVIEW
The export bug you reported is fixed
Hi Nell, on Monday you told us the Export button did nothing in Safari. The fix went live a few minutes ago.
Said to the flock so far
“Thanks for flagging this. We've confirmed exports fail in Safari and a fix is underway. Chrome and Firefox work in the meantime.” Sent to all on Tuesday.
Write an update to all 41
OTHER FLOCKS
Dark mode, please
9
Login loop on mobile
6
```

**"Export to CSV fails on Safari", in the air, Return flight armed (390 px)** (`flock.html#flock-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
flocks-list: /flocks
flocks-list: /flocks, the hunch dismissed with "Not related", drawn for dec7
flocks-list: /flocks, "Make it a flock" made "Can't paste images into invoices", drawn for dec7
flocks-list: /flocks (390 px)
flocks-list: /flocks, the hunch dismissed with "Not related", drawn for dec7 (390 px)
flocks-list: /flocks, "Make it a flock" made "Can't paste images into invoices", drawn for dec7 (390 px)
flock: "Export to CSV fails on Safari", in the air, Return flight armed
flock: "Export to CSV fails on Safari", Return flight switched off, drawn for dec7
flock: "Export to CSV fails on Safari", "Write an update to all 41" open with the preview, drawn for dec7
flock: "Export to CSV fails on Safari", "Update sent to 41 people.", drawn for dec7
flock: "Export to CSV fails on Safari", in the air, Return flight armed (390 px)
flock: "Export to CSV fails on Safari", Return flight switched off, drawn for dec7 (390 px)
flock: "Export to CSV fails on Safari", "Write an update to all 41" open with the preview, drawn for dec7 (390 px)
flock: "Export to CSV fails on Safari", "Update sent to 41 people.", drawn for dec7 (390 px)
flock: "Dark mode, please", no linked issue
flock: "Dark mode, please", no linked issue (390 px)
flock-link-issue: the "Link an issue" dialog
flock-link-issue: the "Link an issue" dialog refusing an issue number GitHub does not know, drawn for dec7
flock-link-issue: the "Link an issue" dialog (390 px)
flock-link-issue: the "Link an issue" dialog refusing an issue number GitHub does not know, drawn for dec7 (390 px)
flock: Return flight, "Invoices missing the VAT number", landed, all told
flock: Return flight, "Invoices missing the VAT number", landed, 3 of 14 notes not delivered, drawn for dec7
flock: Return flight, "Invoices missing the VAT number", landed, all told (390 px)
flock: Return flight, "Invoices missing the VAT number", landed, 3 of 14 notes not delivered, drawn for dec7 (390 px)
flock: "Slack notifications arriving twice", landed and told by hand
flock: "Slack notifications arriving twice", landed and told by hand (390 px)
feedback-list: /feedback, a live screen with no pigeon-2 id
feedback-list: /feedback, three notes from the team, newest first, drawn for dec7
feedback-new: the "New note" dialog, drawn for dec7
feedback-list: /feedback after "Send note", the new note on top as Received, drawn for dec7
feedback-list: /feedback, a live screen with no pigeon-2 id (390 px)
feedback-list: /feedback, three notes from the team, newest first, drawn for dec7 (390 px)
feedback-new: the "New note" dialog, drawn for dec7 (390 px)
feedback-list: /feedback after "Send note", the new note on top as Received, drawn for dec7 (390 px)
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template (390 px)
Skip to content
Pages
FLOCKS / BUG
Export to CSV fails on Safari
Started Monday
29 teams
Safari only
Fix in review
41
people
in this flock
Not fixing this
Arrivals this week
Slowing since the holding reply
9
Mon
17
Tue
11
Wed
4
Thu, so far
Who's in the flock
Newest first
Liv Sandvik
Export just spins forever on my MacBook.
Gmail,Thu
Tunde Afolabi
CSV download does nothing in Safari 17.
Chat, Thu
Hana Morikawa
Cannot export since yesterday.
Gmail,Wed
Anders Koll
CSV download broken on my Mac.
Slack, Tue
Nell Abara
Export button does nothing??
Gmail,Mon
Yusuf Rahal
Is exporting down? Need it for a report.
Chat, Mon
Show the other 35
Linked issue
GitHub #212
Reported
Mon. First 3 messages matched by Ami.
Linked
Mon. Issue opened by Wren from the flock.
Fix in review
Wed. GitHub pull request #482, reviewer Ingrid.
Shipped
Not yet.
Return flight
Armed. The moment #212 ships, all 41 people get a personal note. Nobody has to remember.
PREVIEW
The export bug you reported is fixed
Hi Nell, on Monday you told us the Export button did nothing in Safari. The fix went live a few minutes ago.
Said to the flock so far
“Thanks for flagging this. We've confirmed exports fail in Safari and a fix is underway. Chrome and Firefox work in the meantime.” Sent to all on Tuesday.
Write an update to all 41
OTHER FLOCKS
Dark mode, please
9
Login loop on mobile
6
Find
conversations, messages, pages
Menu
```

### flock-link-issue

*screen.* 



Root classes: `pg-shell`.

Built from: App shell.

**the "Link an issue" dialog** (`flock.html#flock-link-issue`, 1440×1000)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
flocks-list: /flocks
flocks-list: /flocks, the hunch dismissed with "Not related", drawn for dec7
flocks-list: /flocks, "Make it a flock" made "Can't paste images into invoices", drawn for dec7
flocks-list: /flocks (390 px)
flocks-list: /flocks, the hunch dismissed with "Not related", drawn for dec7 (390 px)
flocks-list: /flocks, "Make it a flock" made "Can't paste images into invoices", drawn for dec7 (390 px)
flock: "Export to CSV fails on Safari", in the air, Return flight armed
flock: "Export to CSV fails on Safari", Return flight switched off, drawn for dec7
flock: "Export to CSV fails on Safari", "Write an update to all 41" open with the preview, drawn for dec7
flock: "Export to CSV fails on Safari", "Update sent to 41 people.", drawn for dec7
flock: "Export to CSV fails on Safari", in the air, Return flight armed (390 px)
flock: "Export to CSV fails on Safari", Return flight switched off, drawn for dec7 (390 px)
flock: "Export to CSV fails on Safari", "Write an update to all 41" open with the preview, drawn for dec7 (390 px)
flock: "Export to CSV fails on Safari", "Update sent to 41 people.", drawn for dec7 (390 px)
flock: "Dark mode, please", no linked issue
flock: "Dark mode, please", no linked issue (390 px)
flock-link-issue: the "Link an issue" dialog
flock-link-issue: the "Link an issue" dialog refusing an issue number GitHub does not know, drawn for dec7
flock-link-issue: the "Link an issue" dialog (390 px)
flock-link-issue: the "Link an issue" dialog refusing an issue number GitHub does not know, drawn for dec7 (390 px)
flock: Return flight, "Invoices missing the VAT number", landed, all told
flock: Return flight, "Invoices missing the VAT number", landed, 3 of 14 notes not delivered, drawn for dec7
flock: Return flight, "Invoices missing the VAT number", landed, all told (390 px)
flock: Return flight, "Invoices missing the VAT number", landed, 3 of 14 notes not delivered, drawn for dec7 (390 px)
flock: "Slack notifications arriving twice", landed and told by hand
flock: "Slack notifications arriving twice", landed and told by hand (390 px)
feedback-list: /feedback, a live screen with no pigeon-2 id
feedback-list: /feedback, three notes from the team, newest first, drawn for dec7
feedback-new: the "New note" dialog, drawn for dec7
feedback-list: /feedback after "Send note", the new note on top as Received, drawn for dec7
feedback-list: /feedback, a live screen with no pigeon-2 id (390 px)
feedback-list: /feedback, three notes from the team, newest first, drawn for dec7 (390 px)
feedback-new: the "New note" dialog, drawn for dec7 (390 px)
feedback-list: /feedback after "Send note", the new note on top as Received, drawn for dec7 (390 px)
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template (390 px)
Skip to content
pigeon
Inbox
61
Flocks
3
Ami
6 drafts
Connectors
6 of 6
PIGEONHOLES
Edit
Bug
12
Billing
7
How-to
23
Feature request
9
Urgent
2
Needs a human
3
Kind words
5
Shooed
64
+
New pigeonhole
Ami is working
38 answered alone today. 6 drafts wait for you.
Feedback
0
WC
Wren Castellanos
Head of customers
FLOCKS / FEATURE REQUEST
Dark mode, please
Started Sep 30
9 teams
No issue yet
9
people
in this flock
Not fixing this
Arrivals this week
Steady
2
Mon
2
Tue
3
Wed
2
Thu, so far
Who's in the flock
Newest first
Elodie Naveen
Is dark mode planned?
Gmail, Thu
Ilse Gentile
Dark mode request from our whole team.
Chat, Thu
Amara Fairweather
Would love a dark theme.
Gmail, Wed
Alder Garrity
Dark mode would save my eyes, any plans?
Gmail, Wed
Kestrel Nakagawa
Please add dark mode to the app.
Chat, Tue
Ines Ibarra
A dark theme would be wonderful for evening work.
Gmail, Tue
Show the other 3
Linked issue
No issue linked.
Link an issue
Return flight
Link an issue and Return flight arms itself. When the fix ships, everyone in the flock gets a personal note.
Said to the flock so far
No update yet
An update goes to every person in this flock, in the conversation they started.
Write an update to all 9
OTHER FLOCKS
Export to CSV fails on Safari
41
Login loop on mobile
6
Link an issue
Open a new issue in GitHub with this flock's title and what people said, or link one that exists.
Open a new issue in GitHub
or link an issue that exists
Issue number
Like #212.
Close
Link issue
```

**the "Link an issue" dialog (390 px)** (`flock.html#flock-link-issue-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
flocks-list: /flocks
flocks-list: /flocks, the hunch dismissed with "Not related", drawn for dec7
flocks-list: /flocks, "Make it a flock" made "Can't paste images into invoices", drawn for dec7
flocks-list: /flocks (390 px)
flocks-list: /flocks, the hunch dismissed with "Not related", drawn for dec7 (390 px)
flocks-list: /flocks, "Make it a flock" made "Can't paste images into invoices", drawn for dec7 (390 px)
flock: "Export to CSV fails on Safari", in the air, Return flight armed
flock: "Export to CSV fails on Safari", Return flight switched off, drawn for dec7
flock: "Export to CSV fails on Safari", "Write an update to all 41" open with the preview, drawn for dec7
flock: "Export to CSV fails on Safari", "Update sent to 41 people.", drawn for dec7
flock: "Export to CSV fails on Safari", in the air, Return flight armed (390 px)
flock: "Export to CSV fails on Safari", Return flight switched off, drawn for dec7 (390 px)
flock: "Export to CSV fails on Safari", "Write an update to all 41" open with the preview, drawn for dec7 (390 px)
flock: "Export to CSV fails on Safari", "Update sent to 41 people.", drawn for dec7 (390 px)
flock: "Dark mode, please", no linked issue
flock: "Dark mode, please", no linked issue (390 px)
flock-link-issue: the "Link an issue" dialog
flock-link-issue: the "Link an issue" dialog refusing an issue number GitHub does not know, drawn for dec7
flock-link-issue: the "Link an issue" dialog (390 px)
flock-link-issue: the "Link an issue" dialog refusing an issue number GitHub does not know, drawn for dec7 (390 px)
flock: Return flight, "Invoices missing the VAT number", landed, all told
flock: Return flight, "Invoices missing the VAT number", landed, 3 of 14 notes not delivered, drawn for dec7
flock: Return flight, "Invoices missing the VAT number", landed, all told (390 px)
flock: Return flight, "Invoices missing the VAT number", landed, 3 of 14 notes not delivered, drawn for dec7 (390 px)
flock: "Slack notifications arriving twice", landed and told by hand
flock: "Slack notifications arriving twice", landed and told by hand (390 px)
feedback-list: /feedback, a live screen with no pigeon-2 id
feedback-list: /feedback, three notes from the team, newest first, drawn for dec7
feedback-new: the "New note" dialog, drawn for dec7
feedback-list: /feedback after "Send note", the new note on top as Received, drawn for dec7
feedback-list: /feedback, a live screen with no pigeon-2 id (390 px)
feedback-list: /feedback, three notes from the team, newest first, drawn for dec7 (390 px)
feedback-new: the "New note" dialog, drawn for dec7 (390 px)
feedback-list: /feedback after "Send note", the new note on top as Received, drawn for dec7 (390 px)
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template (390 px)
Skip to content
Pages
FLOCKS / FEATURE REQUEST
Dark mode, please
Started Sep 30
9 teams
No issue yet
9
people
in this flock
Not fixing this
Arrivals this week
Steady
2
Mon
2
Tue
3
Wed
2
Thu, so far
Who's in the flock
Newest first
Elodie Naveen
Is dark mode planned?
Gmail, Thu
Ilse Gentile
Dark mode request from our whole team.
Chat, Thu
Amara Fairweather
Would love a dark theme.
Gmail, Wed
Alder Garrity
Dark mode would save my eyes, any plans?
Gmail, Wed
Kestrel Nakagawa
Please add dark mode to the app.
Chat, Tue
Ines Ibarra
A dark theme would be wonderful for evening work.
Gmail, Tue
Show the other 3
Linked issue
No issue linked.
Link an issue
Return flight
Link an issue and Return flight arms itself. When the fix ships, everyone in the flock gets a personal note.
Said to the flock so far
No update yet
An update goes to every person in this flock, in the conversation they started.
Write an update to all 9
OTHER FLOCKS
Export to CSV fails on Safari
41
Login loop on mobile
6
Find
conversations, messages, pages
Menu
Link an issue
Open a new issue in GitHub with this flock's title and what people said, or link one that exists.
Open a new issue in GitHub
or link an issue that exists
Issue number
Like #212.
Close
Link issue
```

### flocks-list

*screen.* 



Root classes: `pg-shell`.

Built from: App shell.

**/flocks** (`flock.html#flocks-list`, 1440×1000)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
flocks-list: /flocks
flocks-list: /flocks, the hunch dismissed with "Not related", drawn for dec7
flocks-list: /flocks, "Make it a flock" made "Can't paste images into invoices", drawn for dec7
flocks-list: /flocks (390 px)
flocks-list: /flocks, the hunch dismissed with "Not related", drawn for dec7 (390 px)
flocks-list: /flocks, "Make it a flock" made "Can't paste images into invoices", drawn for dec7 (390 px)
flock: "Export to CSV fails on Safari", in the air, Return flight armed
flock: "Export to CSV fails on Safari", Return flight switched off, drawn for dec7
flock: "Export to CSV fails on Safari", "Write an update to all 41" open with the preview, drawn for dec7
flock: "Export to CSV fails on Safari", "Update sent to 41 people.", drawn for dec7
flock: "Export to CSV fails on Safari", in the air, Return flight armed (390 px)
flock: "Export to CSV fails on Safari", Return flight switched off, drawn for dec7 (390 px)
flock: "Export to CSV fails on Safari", "Write an update to all 41" open with the preview, drawn for dec7 (390 px)
flock: "Export to CSV fails on Safari", "Update sent to 41 people.", drawn for dec7 (390 px)
flock: "Dark mode, please", no linked issue
flock: "Dark mode, please", no linked issue (390 px)
flock-link-issue: the "Link an issue" dialog
flock-link-issue: the "Link an issue" dialog refusing an issue number GitHub does not know, drawn for dec7
flock-link-issue: the "Link an issue" dialog (390 px)
flock-link-issue: the "Link an issue" dialog refusing an issue number GitHub does not know, drawn for dec7 (390 px)
flock: Return flight, "Invoices missing the VAT number", landed, all told
flock: Return flight, "Invoices missing the VAT number", landed, 3 of 14 notes not delivered, drawn for dec7
flock: Return flight, "Invoices missing the VAT number", landed, all told (390 px)
flock: Return flight, "Invoices missing the VAT number", landed, 3 of 14 notes not delivered, drawn for dec7 (390 px)
flock: "Slack notifications arriving twice", landed and told by hand
flock: "Slack notifications arriving twice", landed and told by hand (390 px)
feedback-list: /feedback, a live screen with no pigeon-2 id
feedback-list: /feedback, three notes from the team, newest first, drawn for dec7
feedback-new: the "New note" dialog, drawn for dec7
feedback-list: /feedback after "Send note", the new note on top as Received, drawn for dec7
feedback-list: /feedback, a live screen with no pigeon-2 id (390 px)
feedback-list: /feedback, three notes from the team, newest first, drawn for dec7 (390 px)
feedback-new: the "New note" dialog, drawn for dec7 (390 px)
feedback-list: /feedback after "Send note", the new note on top as Received, drawn for dec7 (390 px)
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template (390 px)
Skip to content
pigeon
Inbox
61
Flocks
3
Ami
6 drafts
Connectors
6 of 6
PIGEONHOLES
Edit
Bug
12
Billing
7
How-to
23
Feature request
9
Urgent
2
Needs a human
3
Kind words
5
Shooed
64
+
New pigeonhole
Feedback
0
WC
Wren Castellanos
Head of customers
Flocks
Ranked by how many people each problem is hurting right now.
Ami has a hunch: 4 messages since this morning look like the same problem.
"Can't paste images into invoices" from four different teams, all on the new editor.
Make it a flock
Not related
IN THE AIR
41
Export to CSV fails on Safari
Bug
Since Monday
Fix in review
Linked to #212. Return flight is armed for all 41.
Open flock
9
Dark mode, please
Feature request
Since Sep 30
No issue yet
Steady trickle. Nobody has decided whether to build it.
Open flock
6
Login loop on mobile
Bug
Since yesterday
Investigating
Linked to #219. Growing: 4 of the 6 arrived today.
Open flock
LANDED THIS MONTH
Invoices missing the VAT number
14 people. Fixed Oct 29, and all 14 were told the same hour.
Slack notifications arriving twice
8 people. Fixed Oct 21. Wren told all 8 by hand, before Return flight existed.
```

**/flocks (390 px)** (`flock.html#flocks-list-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
flocks-list: /flocks
flocks-list: /flocks, the hunch dismissed with "Not related", drawn for dec7
flocks-list: /flocks, "Make it a flock" made "Can't paste images into invoices", drawn for dec7
flocks-list: /flocks (390 px)
flocks-list: /flocks, the hunch dismissed with "Not related", drawn for dec7 (390 px)
flocks-list: /flocks, "Make it a flock" made "Can't paste images into invoices", drawn for dec7 (390 px)
flock: "Export to CSV fails on Safari", in the air, Return flight armed
flock: "Export to CSV fails on Safari", Return flight switched off, drawn for dec7
flock: "Export to CSV fails on Safari", "Write an update to all 41" open with the preview, drawn for dec7
flock: "Export to CSV fails on Safari", "Update sent to 41 people.", drawn for dec7
flock: "Export to CSV fails on Safari", in the air, Return flight armed (390 px)
flock: "Export to CSV fails on Safari", Return flight switched off, drawn for dec7 (390 px)
flock: "Export to CSV fails on Safari", "Write an update to all 41" open with the preview, drawn for dec7 (390 px)
flock: "Export to CSV fails on Safari", "Update sent to 41 people.", drawn for dec7 (390 px)
flock: "Dark mode, please", no linked issue
flock: "Dark mode, please", no linked issue (390 px)
flock-link-issue: the "Link an issue" dialog
flock-link-issue: the "Link an issue" dialog refusing an issue number GitHub does not know, drawn for dec7
flock-link-issue: the "Link an issue" dialog (390 px)
flock-link-issue: the "Link an issue" dialog refusing an issue number GitHub does not know, drawn for dec7 (390 px)
flock: Return flight, "Invoices missing the VAT number", landed, all told
flock: Return flight, "Invoices missing the VAT number", landed, 3 of 14 notes not delivered, drawn for dec7
flock: Return flight, "Invoices missing the VAT number", landed, all told (390 px)
flock: Return flight, "Invoices missing the VAT number", landed, 3 of 14 notes not delivered, drawn for dec7 (390 px)
flock: "Slack notifications arriving twice", landed and told by hand
flock: "Slack notifications arriving twice", landed and told by hand (390 px)
feedback-list: /feedback, a live screen with no pigeon-2 id
feedback-list: /feedback, three notes from the team, newest first, drawn for dec7
feedback-new: the "New note" dialog, drawn for dec7
feedback-list: /feedback after "Send note", the new note on top as Received, drawn for dec7
feedback-list: /feedback, a live screen with no pigeon-2 id (390 px)
feedback-list: /feedback, three notes from the team, newest first, drawn for dec7 (390 px)
feedback-new: the "New note" dialog, drawn for dec7 (390 px)
feedback-list: /feedback after "Send note", the new note on top as Received, drawn for dec7 (390 px)
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template
return-flight-email: the note to Dalia Winslow, "The VAT number bug you reported is fixed", from the live template (390 px)
Skip to content
Pages
Flocks
Ranked by how many people each problem is hurting right now.
Ami has a hunch: 4 messages since this morning look like the same problem.
"Can't paste images into invoices" from four different teams, all on the new editor.
Make it a flock
Not related
IN THE AIR
41
Export to CSV fails on Safari
Bug
Since Monday
Fix in review
Linked to #212. Return flight is armed for all 41.
Open flock
9
Dark mode, please
Feature request
Since Sep 30
No issue yet
Steady trickle. Nobody has decided whether to build it.
Open flock
6
Login loop on mobile
Bug
Since yesterday
Investigating
Linked to #219. Growing: 4 of the 6 arrived today.
Open flock
LANDED THIS MONTH
Invoices missing the VAT number
14 people. Fixed Oct 29, and all 14 were told the same hour.
Slack notifications arriving twice
8 people. Fixed Oct 21. Wren told all 8 by hand, before Return flight existed.
Find
conversations, messages, pages
Menu
```

## Screens: Handoff

### handoff

*screen.* 



Root classes: `pg-shell`.

Built from: App shell.

**/inbox/needs-a-human, the first conversation open** (`handoff.html#handoff`, 1440×1000)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
handoff: /inbox/needs-a-human, the first conversation open
inbox-list-phone: /inbox/needs-a-human, the list alone (390 px)
handoff: a Needs a human conversation open
inbox-conversation-phone: a Needs a human conversation (390 px)
handoff: Write the reply pressed, an empty composer that sends as Wren, drawn for dec7
inbox-conversation-phone: Write the reply pressed, an empty composer that sends as Wren, drawn for dec7 (390 px)
handoff: Ask Ami for a starting point pressed, Ami's draft in the composer to edit, drawn for dec7
inbox-conversation-phone: Ask Ami for a starting point pressed, Ami's draft in the composer to edit, drawn for dec7 (390 px)
handoff: Ask Ami for a starting point while Ami is paused, the composer still works, drawn for dec7
inbox-conversation-phone: Ask Ami for a starting point while Ami is paused, the composer still works, drawn for dec7 (390 px)
handoff: Marisol looped in, shown under Who's on it, nobody emailed, drawn for dec7
inbox-conversation-phone: Marisol looped in, nobody emailed, drawn for dec7 (390 px)
handoff: after Wren replies, Sent by Wren, still in Needs a human until done, drawn for dec7
inbox-conversation-phone: after Wren replies, Sent by Wren, still in Needs a human until done, drawn for dec7 (390 px)
Skip to content
pigeon
Inbox
61
Flocks
3
Ami
6 drafts
Connectors
6 of 6
PIGEONHOLES
Edit
Bug
12
Billing
7
How-to
23
Feature request
9
Urgent
2
Needs a human
3
Kind words
5
Shooed
64
+
New pigeonhole
Feedback
0
WC
Wren Castellanos
Head of customers
Needs a human
3 open
Ami stepped back from these, and says why.
Viktor Elmgren
10:05 AM
Changing our renewal terms
Hi, our renewal is coming up on December 1st. Before we sign again we'd like to talk about a two-year term, and whether
Contract question
Paola Benedetti
9:22 AM
Second time asking about data deletion
This is the second time I am asking about deleting our data, and nobody has answered me yet. Please write back today.
Upset twice
Emeka Nwosu
Yesterday
Can you fill in our security questionnaire?
Our procurement team needs a completed security questionnaire before we can renew. Can you fill in the attached form?
Legal and security
Changing our renewal terms
Needs a human
Assigned to Wren
Promised a reply today
Done
Snooze
Move
Viktor Elmgren at Tidewater Partners
10:05 AM via Gmail
Hi, our renewal is coming up on December 1st. Before we sign again we'd like to talk about a two-year term, and whether the contract can include a clause about where our data is stored. Who should I speak to?
Ami
sent a holding reply
10:06 AM
Hi Viktor, thanks for raising this ahead of the renewal. Contract terms are handled personally by our team, so I've passed this to Wren with everything you've said. You'll hear from her today.
Why Ami stepped back
Handoff note for Wren
The rule
House rule: anything legal or about contracts goes to a human. Ami did not discuss terms or prices.
The facts
Studio plan, 12 seats, $348 a month. Renews December 1. Customer since January 2025, no open problems.
Worth knowing
Data storage clauses are part of the Agency plan. Marisol handled the last two-year deal in September.
Write the reply
Ask Ami for a starting point
Loop in Marisol
VE
Viktor Elmgren
Tidewater Partners
viktor.elmgren@tidewater.example
Plan
Studio, 12 seats
Renews
Dec 1
Customer since
Jan 2025
Conversations
9
WHO'S ON IT
Wren, owner
Marisol, suggested by Ami
EARLIER
Add three more seats
Answered by Ami, Oct 2
You saved my launch
Kind words, Aug 19
```

## Screens: First run

### invite-accept

*screen.* 



Root classes: `sign-in`.

Built from: Sign-in frame.

**the invitation link, signed out, Join Bird Seed on Pigeon, drawn for dec7** (`team.html#invite-accept`, 1440×1000)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
team: /team, the team and the invitations
team: /team, the team and the invitations (390 px)
team: on Flock, inviting adds a seat, the price before sending (drawn for billing)
team: on Flock, inviting adds a seat, the price before sending (drawn for billing) (390 px)
team: on Fledgling, a third person refused (drawn for billing)
team: on Fledgling, a third person refused (drawn for billing) (390 px)
team: invitation sent to new@birdseed.example, listed as sent just now, drawn for dec7
team: invitation sent to new@birdseed.example, listed as sent just now, drawn for dec7 (390 px)
team: inviting someone already on the team, refused, drawn for dec7
team: inviting someone already on the team, refused, drawn for dec7 (390 px)
team: an address that isn't an email, refused, drawn for dec7
team: an address that isn't an email, refused, drawn for dec7 (390 px)
team: Kwame's view as a teammate, inviting still works, drawn for dec7
team: Kwame's view as a teammate, inviting still works, drawn for dec7 (390 px)
invite-accept: the invitation link, signed out, Join Bird Seed on Pigeon, drawn for dec7
invite-accept: the invitation link, signed out, Join Bird Seed on Pigeon, drawn for dec7 (390 px)
invite-expired: an invitation that was used or has expired, drawn for dec7
invite-expired: an invitation that was used or has expired, drawn for dec7 (390 px)
pigeon
Join Bird Seed on Pigeon
Wren Castellanos invited you to answer Bird Seed's customers together. This invitation is for new@birdseed.example.
Join Bird Seed
or
Join with Google
```

**the invitation link, signed out, Join Bird Seed on Pigeon, drawn for dec7 (390 px)** (`team.html#invite-accept-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
team: /team, the team and the invitations
team: /team, the team and the invitations (390 px)
team: on Flock, inviting adds a seat, the price before sending (drawn for billing)
team: on Flock, inviting adds a seat, the price before sending (drawn for billing) (390 px)
team: on Fledgling, a third person refused (drawn for billing)
team: on Fledgling, a third person refused (drawn for billing) (390 px)
team: invitation sent to new@birdseed.example, listed as sent just now, drawn for dec7
team: invitation sent to new@birdseed.example, listed as sent just now, drawn for dec7 (390 px)
team: inviting someone already on the team, refused, drawn for dec7
team: inviting someone already on the team, refused, drawn for dec7 (390 px)
team: an address that isn't an email, refused, drawn for dec7
team: an address that isn't an email, refused, drawn for dec7 (390 px)
team: Kwame's view as a teammate, inviting still works, drawn for dec7
team: Kwame's view as a teammate, inviting still works, drawn for dec7 (390 px)
invite-accept: the invitation link, signed out, Join Bird Seed on Pigeon, drawn for dec7
invite-accept: the invitation link, signed out, Join Bird Seed on Pigeon, drawn for dec7 (390 px)
invite-expired: an invitation that was used or has expired, drawn for dec7
invite-expired: an invitation that was used or has expired, drawn for dec7 (390 px)
pigeon
Join Bird Seed on Pigeon
Wren Castellanos invited you to answer Bird Seed's customers together. This invitation is for new@birdseed.example.
Join Bird Seed
or
Join with Google
```

### invite-expired

*screen.* 



Root classes: `sign-in`.

Built from: Sign-in frame.

**an invitation that was used or has expired, drawn for dec7** (`team.html#invite-expired`, 1440×1000)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
team: /team, the team and the invitations
team: /team, the team and the invitations (390 px)
team: on Flock, inviting adds a seat, the price before sending (drawn for billing)
team: on Flock, inviting adds a seat, the price before sending (drawn for billing) (390 px)
team: on Fledgling, a third person refused (drawn for billing)
team: on Fledgling, a third person refused (drawn for billing) (390 px)
team: invitation sent to new@birdseed.example, listed as sent just now, drawn for dec7
team: invitation sent to new@birdseed.example, listed as sent just now, drawn for dec7 (390 px)
team: inviting someone already on the team, refused, drawn for dec7
team: inviting someone already on the team, refused, drawn for dec7 (390 px)
team: an address that isn't an email, refused, drawn for dec7
team: an address that isn't an email, refused, drawn for dec7 (390 px)
team: Kwame's view as a teammate, inviting still works, drawn for dec7
team: Kwame's view as a teammate, inviting still works, drawn for dec7 (390 px)
invite-accept: the invitation link, signed out, Join Bird Seed on Pigeon, drawn for dec7
invite-accept: the invitation link, signed out, Join Bird Seed on Pigeon, drawn for dec7 (390 px)
invite-expired: an invitation that was used or has expired, drawn for dec7
invite-expired: an invitation that was used or has expired, drawn for dec7 (390 px)
pigeon
This invitation can't be used
It was already used or has expired. Ask Wren Castellanos, who invited you, for a new one.
Already joined? Sign in
```

**an invitation that was used or has expired, drawn for dec7 (390 px)** (`team.html#invite-expired-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
team: /team, the team and the invitations
team: /team, the team and the invitations (390 px)
team: on Flock, inviting adds a seat, the price before sending (drawn for billing)
team: on Flock, inviting adds a seat, the price before sending (drawn for billing) (390 px)
team: on Fledgling, a third person refused (drawn for billing)
team: on Fledgling, a third person refused (drawn for billing) (390 px)
team: invitation sent to new@birdseed.example, listed as sent just now, drawn for dec7
team: invitation sent to new@birdseed.example, listed as sent just now, drawn for dec7 (390 px)
team: inviting someone already on the team, refused, drawn for dec7
team: inviting someone already on the team, refused, drawn for dec7 (390 px)
team: an address that isn't an email, refused, drawn for dec7
team: an address that isn't an email, refused, drawn for dec7 (390 px)
team: Kwame's view as a teammate, inviting still works, drawn for dec7
team: Kwame's view as a teammate, inviting still works, drawn for dec7 (390 px)
invite-accept: the invitation link, signed out, Join Bird Seed on Pigeon, drawn for dec7
invite-accept: the invitation link, signed out, Join Bird Seed on Pigeon, drawn for dec7 (390 px)
invite-expired: an invitation that was used or has expired, drawn for dec7
invite-expired: an invitation that was used or has expired, drawn for dec7 (390 px)
pigeon
This invitation can't be used
It was already used or has expired. Ask Wren Castellanos, who invited you, for a new one.
Already joined? Sign in
```

### onboarding-address

*screen.* 



Root classes: `ob-wizard`.

Built from: Onboarding frame.

**step 1, "Your inbox", nothing entered** (`first-run.html#onboarding-address`, 1440×1000)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
sign-in: /sign-in, signed out
sign-in: /sign-in, signed out (390 px)
sign-in-sent: "Check your email" after Send link
sign-in-sent: "Check your email" after Send link (390 px)
sign-in-expired: a link that cannot be used (/sign-in#token=…)
sign-in-expired: a link that cannot be used (/sign-in#token=…) (390 px)
onboarding-address: step 1, "Your inbox", nothing entered
onboarding-address: step 1, "Your inbox", nothing entered (390 px)
onboarding-address: Gmail connected, the past mail and the history choice
onboarding-address: Gmail connected, the past mail and the history choice (390 px)
onboarding-pigeonholes: step 2 with the seed's read
onboarding-pigeonholes: step 2 with the seed's read (390 px)
onboarding-pigeonholes: step 2 after the Gmail trip, the fake inbox read
onboarding-pigeonholes: step 2 after the Gmail trip, the fake inbox read (390 px)
onboarding-connectors: step 3, 0 of 3 connected
onboarding-connectors: step 3, 0 of 3 connected (390 px)
onboarding-autonomy: step 4, "The leash"
onboarding-autonomy: step 4, "The leash" (390 px)
onboarding-done: "All set", "Ami is in the air."
onboarding-done: "All set", "Ami is in the air." (390 px)
inbox: the inbox right after onboarding
inbox: the inbox right after onboarding (390 px)
pigeon
1
Your inbox
2
Pigeonholes
3
Connectors
4
The leash
Takes about four minutes. Ami won't send a single reply until you say so.
Sign out
STEP 1 OF 4
Where do your customers write to you?
Connect the address and Ami starts by reading, not replying.
Support address
Connect Gmail
Read and send only for this one address.
More places messages can land. Add them now or later.
Slack shared channels
Chat widget
Skip for now
```

**step 1, "Your inbox", nothing entered (390 px)** (`first-run.html#onboarding-address-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
sign-in: /sign-in, signed out
sign-in: /sign-in, signed out (390 px)
sign-in-sent: "Check your email" after Send link
sign-in-sent: "Check your email" after Send link (390 px)
sign-in-expired: a link that cannot be used (/sign-in#token=…)
sign-in-expired: a link that cannot be used (/sign-in#token=…) (390 px)
onboarding-address: step 1, "Your inbox", nothing entered
onboarding-address: step 1, "Your inbox", nothing entered (390 px)
onboarding-address: Gmail connected, the past mail and the history choice
onboarding-address: Gmail connected, the past mail and the history choice (390 px)
onboarding-pigeonholes: step 2 with the seed's read
onboarding-pigeonholes: step 2 with the seed's read (390 px)
onboarding-pigeonholes: step 2 after the Gmail trip, the fake inbox read
onboarding-pigeonholes: step 2 after the Gmail trip, the fake inbox read (390 px)
onboarding-connectors: step 3, 0 of 3 connected
onboarding-connectors: step 3, 0 of 3 connected (390 px)
onboarding-autonomy: step 4, "The leash"
onboarding-autonomy: step 4, "The leash" (390 px)
onboarding-done: "All set", "Ami is in the air."
onboarding-done: "All set", "Ami is in the air." (390 px)
inbox: the inbox right after onboarding
inbox: the inbox right after onboarding (390 px)
1
2
3
4
Sign out
STEP 1 OF 4
Where do your customers write to you?
Connect the address and Ami starts by reading, not replying.
Support address
Connect Gmail
Read and send only for this one address.
More places messages can land. Add them now or later.
Slack shared channels
Chat widget
Skip for now
Sign out
```

### onboarding-autonomy

*screen.* 



Root classes: `ob-wizard`.

Built from: Onboarding frame.

**step 4, "The leash"** (`first-run.html#onboarding-autonomy`, 1440×1000)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
sign-in: /sign-in, signed out
sign-in: /sign-in, signed out (390 px)
sign-in-sent: "Check your email" after Send link
sign-in-sent: "Check your email" after Send link (390 px)
sign-in-expired: a link that cannot be used (/sign-in#token=…)
sign-in-expired: a link that cannot be used (/sign-in#token=…) (390 px)
onboarding-address: step 1, "Your inbox", nothing entered
onboarding-address: step 1, "Your inbox", nothing entered (390 px)
onboarding-address: Gmail connected, the past mail and the history choice
onboarding-address: Gmail connected, the past mail and the history choice (390 px)
onboarding-pigeonholes: step 2 with the seed's read
onboarding-pigeonholes: step 2 with the seed's read (390 px)
onboarding-pigeonholes: step 2 after the Gmail trip, the fake inbox read
onboarding-pigeonholes: step 2 after the Gmail trip, the fake inbox read (390 px)
onboarding-connectors: step 3, 0 of 3 connected
onboarding-connectors: step 3, 0 of 3 connected (390 px)
onboarding-autonomy: step 4, "The leash"
onboarding-autonomy: step 4, "The leash" (390 px)
onboarding-done: "All set", "Ami is in the air."
onboarding-done: "All set", "Ami is in the air." (390 px)
inbox: the inbox right after onboarding
inbox: the inbox right after onboarding (390 px)
pigeon
1
Your inbox
2
Pigeonholes
3
Connectors
4
The leash
Takes about four minutes. Ami won't send a single reply until you say so.
Sign out
STEP 4 OF 4
How long a leash?
Pick a starting point for every pigeonhole. You can loosen or tighten each one later.
Starting autonomy
Draft only
Ami writes every reply and a person sends it.
Ask first
Ami sends after one tap of approval.
Send
Ami replies on its own and logs what it did.
Back
Release Ami
```

**step 4, "The leash" (390 px)** (`first-run.html#onboarding-autonomy-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
sign-in: /sign-in, signed out
sign-in: /sign-in, signed out (390 px)
sign-in-sent: "Check your email" after Send link
sign-in-sent: "Check your email" after Send link (390 px)
sign-in-expired: a link that cannot be used (/sign-in#token=…)
sign-in-expired: a link that cannot be used (/sign-in#token=…) (390 px)
onboarding-address: step 1, "Your inbox", nothing entered
onboarding-address: step 1, "Your inbox", nothing entered (390 px)
onboarding-address: Gmail connected, the past mail and the history choice
onboarding-address: Gmail connected, the past mail and the history choice (390 px)
onboarding-pigeonholes: step 2 with the seed's read
onboarding-pigeonholes: step 2 with the seed's read (390 px)
onboarding-pigeonholes: step 2 after the Gmail trip, the fake inbox read
onboarding-pigeonholes: step 2 after the Gmail trip, the fake inbox read (390 px)
onboarding-connectors: step 3, 0 of 3 connected
onboarding-connectors: step 3, 0 of 3 connected (390 px)
onboarding-autonomy: step 4, "The leash"
onboarding-autonomy: step 4, "The leash" (390 px)
onboarding-done: "All set", "Ami is in the air."
onboarding-done: "All set", "Ami is in the air." (390 px)
inbox: the inbox right after onboarding
inbox: the inbox right after onboarding (390 px)
1
2
3
4
Sign out
STEP 4 OF 4
How long a leash?
Pick a starting point for every pigeonhole. You can loosen or tighten each one later.
Starting autonomy
Draft only
Ami writes every reply and a person sends it.
Ask first
Ami sends after one tap of approval.
Send
Ami replies on its own and logs what it did.
Back
Release Ami
Sign out
```

### onboarding-connectors

*screen.* 



Root classes: `ob-wizard`.

Built from: Onboarding frame.

**step 3, 0 of 3 connected** (`first-run.html#onboarding-connectors`, 1440×1000)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
sign-in: /sign-in, signed out
sign-in: /sign-in, signed out (390 px)
sign-in-sent: "Check your email" after Send link
sign-in-sent: "Check your email" after Send link (390 px)
sign-in-expired: a link that cannot be used (/sign-in#token=…)
sign-in-expired: a link that cannot be used (/sign-in#token=…) (390 px)
onboarding-address: step 1, "Your inbox", nothing entered
onboarding-address: step 1, "Your inbox", nothing entered (390 px)
onboarding-address: Gmail connected, the past mail and the history choice
onboarding-address: Gmail connected, the past mail and the history choice (390 px)
onboarding-pigeonholes: step 2 with the seed's read
onboarding-pigeonholes: step 2 with the seed's read (390 px)
onboarding-pigeonholes: step 2 after the Gmail trip, the fake inbox read
onboarding-pigeonholes: step 2 after the Gmail trip, the fake inbox read (390 px)
onboarding-connectors: step 3, 0 of 3 connected
onboarding-connectors: step 3, 0 of 3 connected (390 px)
onboarding-autonomy: step 4, "The leash"
onboarding-autonomy: step 4, "The leash" (390 px)
onboarding-done: "All set", "Ami is in the air."
onboarding-done: "All set", "Ami is in the air." (390 px)
inbox: the inbox right after onboarding
inbox: the inbox right after onboarding (390 px)
pigeon
1
Your inbox
2
Pigeonholes
3
Connectors
4
The leash
Takes about four minutes. Ami won't send a single reply until you say so.
Sign out
STEP 3 OF 4
Give Ami something to go on.
The more Ami can check, the fewer questions come back to you. Skip any of these and add them later.
Stripe
Charges and plans, for billing answers.
Connect
Notion
Your help pages and internal notes.
Connect
Sentry
Errors, matched to bug reports.
Coming soon
Linear
Turn a flock into an issue.
Coming soon
GitHub
Know the moment a fix ships.
Connect
0 of 3 connected. Slack and the chat widget live under Connectors too.
Back
Skip for now
```

**step 3, 0 of 3 connected (390 px)** (`first-run.html#onboarding-connectors-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
sign-in: /sign-in, signed out
sign-in: /sign-in, signed out (390 px)
sign-in-sent: "Check your email" after Send link
sign-in-sent: "Check your email" after Send link (390 px)
sign-in-expired: a link that cannot be used (/sign-in#token=…)
sign-in-expired: a link that cannot be used (/sign-in#token=…) (390 px)
onboarding-address: step 1, "Your inbox", nothing entered
onboarding-address: step 1, "Your inbox", nothing entered (390 px)
onboarding-address: Gmail connected, the past mail and the history choice
onboarding-address: Gmail connected, the past mail and the history choice (390 px)
onboarding-pigeonholes: step 2 with the seed's read
onboarding-pigeonholes: step 2 with the seed's read (390 px)
onboarding-pigeonholes: step 2 after the Gmail trip, the fake inbox read
onboarding-pigeonholes: step 2 after the Gmail trip, the fake inbox read (390 px)
onboarding-connectors: step 3, 0 of 3 connected
onboarding-connectors: step 3, 0 of 3 connected (390 px)
onboarding-autonomy: step 4, "The leash"
onboarding-autonomy: step 4, "The leash" (390 px)
onboarding-done: "All set", "Ami is in the air."
onboarding-done: "All set", "Ami is in the air." (390 px)
inbox: the inbox right after onboarding
inbox: the inbox right after onboarding (390 px)
1
2
3
4
Sign out
STEP 3 OF 4
Give Ami something to go on.
The more Ami can check, the fewer questions come back to you. Skip any of these and add them later.
Stripe
Charges and plans, for billing answers.
Connect
Notion
Your help pages and internal notes.
Connect
Sentry
Errors, matched to bug reports.
Coming soon
Linear
Turn a flock into an issue.
Coming soon
GitHub
Know the moment a fix ships.
Connect
0 of 3 connected. Slack and the chat widget live under Connectors too.
Back
Skip for now
Sign out
```

### onboarding-done

*screen.* 



Root classes: `ob-wizard`.

Built from: Onboarding frame.

**"All set", "Ami is in the air."** (`first-run.html#onboarding-done`, 1440×1000)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
sign-in: /sign-in, signed out
sign-in: /sign-in, signed out (390 px)
sign-in-sent: "Check your email" after Send link
sign-in-sent: "Check your email" after Send link (390 px)
sign-in-expired: a link that cannot be used (/sign-in#token=…)
sign-in-expired: a link that cannot be used (/sign-in#token=…) (390 px)
onboarding-address: step 1, "Your inbox", nothing entered
onboarding-address: step 1, "Your inbox", nothing entered (390 px)
onboarding-address: Gmail connected, the past mail and the history choice
onboarding-address: Gmail connected, the past mail and the history choice (390 px)
onboarding-pigeonholes: step 2 with the seed's read
onboarding-pigeonholes: step 2 with the seed's read (390 px)
onboarding-pigeonholes: step 2 after the Gmail trip, the fake inbox read
onboarding-pigeonholes: step 2 after the Gmail trip, the fake inbox read (390 px)
onboarding-connectors: step 3, 0 of 3 connected
onboarding-connectors: step 3, 0 of 3 connected (390 px)
onboarding-autonomy: step 4, "The leash"
onboarding-autonomy: step 4, "The leash" (390 px)
onboarding-done: "All set", "Ami is in the air."
onboarding-done: "All set", "Ami is in the air." (390 px)
inbox: the inbox right after onboarding
inbox: the inbox right after onboarding (390 px)
pigeon
1
Your inbox
2
Pigeonholes
3
Connectors
4
The leash
Takes about four minutes. Ami won't send a single reply until you say so.
Sign out
ALL SET
Ami is in the air.
New messages are sorted as they land, and drafts wait for you.
2 messages sorted into 2 pigeonholes
2 connectors live, more whenever you want them
Every pigeonhole starts on "Draft only"
Open the inbox
Start over
```

**"All set", "Ami is in the air." (390 px)** (`first-run.html#onboarding-done-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
sign-in: /sign-in, signed out
sign-in: /sign-in, signed out (390 px)
sign-in-sent: "Check your email" after Send link
sign-in-sent: "Check your email" after Send link (390 px)
sign-in-expired: a link that cannot be used (/sign-in#token=…)
sign-in-expired: a link that cannot be used (/sign-in#token=…) (390 px)
onboarding-address: step 1, "Your inbox", nothing entered
onboarding-address: step 1, "Your inbox", nothing entered (390 px)
onboarding-address: Gmail connected, the past mail and the history choice
onboarding-address: Gmail connected, the past mail and the history choice (390 px)
onboarding-pigeonholes: step 2 with the seed's read
onboarding-pigeonholes: step 2 with the seed's read (390 px)
onboarding-pigeonholes: step 2 after the Gmail trip, the fake inbox read
onboarding-pigeonholes: step 2 after the Gmail trip, the fake inbox read (390 px)
onboarding-connectors: step 3, 0 of 3 connected
onboarding-connectors: step 3, 0 of 3 connected (390 px)
onboarding-autonomy: step 4, "The leash"
onboarding-autonomy: step 4, "The leash" (390 px)
onboarding-done: "All set", "Ami is in the air."
onboarding-done: "All set", "Ami is in the air." (390 px)
inbox: the inbox right after onboarding
inbox: the inbox right after onboarding (390 px)
1
2
3
4
Sign out
ALL SET
Ami is in the air.
New messages are sorted as they land, and drafts wait for you.
2 messages sorted into 2 pigeonholes
2 connectors live, more whenever you want them
Every pigeonhole starts on "Draft only"
Open the inbox
Start over
Sign out
```

### onboarding-pigeonholes

*screen.* 



Root classes: `ob-wizard`.

Built from: Onboarding frame.

**step 2 with the seed's read** (`first-run.html#onboarding-pigeonholes`, 1440×1000)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
sign-in: /sign-in, signed out
sign-in: /sign-in, signed out (390 px)
sign-in-sent: "Check your email" after Send link
sign-in-sent: "Check your email" after Send link (390 px)
sign-in-expired: a link that cannot be used (/sign-in#token=…)
sign-in-expired: a link that cannot be used (/sign-in#token=…) (390 px)
onboarding-address: step 1, "Your inbox", nothing entered
onboarding-address: step 1, "Your inbox", nothing entered (390 px)
onboarding-address: Gmail connected, the past mail and the history choice
onboarding-address: Gmail connected, the past mail and the history choice (390 px)
onboarding-pigeonholes: step 2 with the seed's read
onboarding-pigeonholes: step 2 with the seed's read (390 px)
onboarding-pigeonholes: step 2 after the Gmail trip, the fake inbox read
onboarding-pigeonholes: step 2 after the Gmail trip, the fake inbox read (390 px)
onboarding-connectors: step 3, 0 of 3 connected
onboarding-connectors: step 3, 0 of 3 connected (390 px)
onboarding-autonomy: step 4, "The leash"
onboarding-autonomy: step 4, "The leash" (390 px)
onboarding-done: "All set", "Ami is in the air."
onboarding-done: "All set", "Ami is in the air." (390 px)
inbox: the inbox right after onboarding
inbox: the inbox right after onboarding (390 px)
pigeon
1
Your inbox
2
Pigeonholes
3
Connectors
4
The leash
Takes about four minutes. Ami won't send a single reply until you say so.
Sign out
STEP 2 OF 4
Ami read your last 500 messages.
Here's how they sort. Rename, merge, or add pigeonholes whenever you like.
How-to
188
Bug
96
Billing
71
Feature request
64
Shooed
38
Kind words
31
Urgent
12
Ami also spotted your first flock.
23 of those messages are the same export bug, from 23 different people.
Back
Continue
```

**step 2 with the seed's read (390 px)** (`first-run.html#onboarding-pigeonholes-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
sign-in: /sign-in, signed out
sign-in: /sign-in, signed out (390 px)
sign-in-sent: "Check your email" after Send link
sign-in-sent: "Check your email" after Send link (390 px)
sign-in-expired: a link that cannot be used (/sign-in#token=…)
sign-in-expired: a link that cannot be used (/sign-in#token=…) (390 px)
onboarding-address: step 1, "Your inbox", nothing entered
onboarding-address: step 1, "Your inbox", nothing entered (390 px)
onboarding-address: Gmail connected, the past mail and the history choice
onboarding-address: Gmail connected, the past mail and the history choice (390 px)
onboarding-pigeonholes: step 2 with the seed's read
onboarding-pigeonholes: step 2 with the seed's read (390 px)
onboarding-pigeonholes: step 2 after the Gmail trip, the fake inbox read
onboarding-pigeonholes: step 2 after the Gmail trip, the fake inbox read (390 px)
onboarding-connectors: step 3, 0 of 3 connected
onboarding-connectors: step 3, 0 of 3 connected (390 px)
onboarding-autonomy: step 4, "The leash"
onboarding-autonomy: step 4, "The leash" (390 px)
onboarding-done: "All set", "Ami is in the air."
onboarding-done: "All set", "Ami is in the air." (390 px)
inbox: the inbox right after onboarding
inbox: the inbox right after onboarding (390 px)
1
2
3
4
Sign out
STEP 2 OF 4
Ami read your last 500 messages.
Here's how they sort. Rename, merge, or add pigeonholes whenever you like.
How-to
188
Bug
96
Billing
71
Feature request
64
Shooed
38
Kind words
31
Urgent
12
Ami also spotted your first flock.
23 of those messages are the same export bug, from 23 different people.
Back
Continue
Sign out
```

### sign-in

*screen.* 



Root classes: `sign-in`.

Built from: Sign-in frame.

**/sign-in, signed out** (`first-run.html#sign-in`, 1440×1000)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
sign-in: /sign-in, signed out
sign-in: /sign-in, signed out (390 px)
sign-in-sent: "Check your email" after Send link
sign-in-sent: "Check your email" after Send link (390 px)
sign-in-expired: a link that cannot be used (/sign-in#token=…)
sign-in-expired: a link that cannot be used (/sign-in#token=…) (390 px)
onboarding-address: step 1, "Your inbox", nothing entered
onboarding-address: step 1, "Your inbox", nothing entered (390 px)
onboarding-address: Gmail connected, the past mail and the history choice
onboarding-address: Gmail connected, the past mail and the history choice (390 px)
onboarding-pigeonholes: step 2 with the seed's read
onboarding-pigeonholes: step 2 with the seed's read (390 px)
onboarding-pigeonholes: step 2 after the Gmail trip, the fake inbox read
onboarding-pigeonholes: step 2 after the Gmail trip, the fake inbox read (390 px)
onboarding-connectors: step 3, 0 of 3 connected
onboarding-connectors: step 3, 0 of 3 connected (390 px)
onboarding-autonomy: step 4, "The leash"
onboarding-autonomy: step 4, "The leash" (390 px)
onboarding-done: "All set", "Ami is in the air."
onboarding-done: "All set", "Ami is in the air." (390 px)
inbox: the inbox right after onboarding
inbox: the inbox right after onboarding (390 px)
pigeon
Sign in to Pigeon
Enter your email and we'll send you a link.
Continue with Google
or
Email
Send link
```

**/sign-in, signed out (390 px)** (`first-run.html#sign-in-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
sign-in: /sign-in, signed out
sign-in: /sign-in, signed out (390 px)
sign-in-sent: "Check your email" after Send link
sign-in-sent: "Check your email" after Send link (390 px)
sign-in-expired: a link that cannot be used (/sign-in#token=…)
sign-in-expired: a link that cannot be used (/sign-in#token=…) (390 px)
onboarding-address: step 1, "Your inbox", nothing entered
onboarding-address: step 1, "Your inbox", nothing entered (390 px)
onboarding-address: Gmail connected, the past mail and the history choice
onboarding-address: Gmail connected, the past mail and the history choice (390 px)
onboarding-pigeonholes: step 2 with the seed's read
onboarding-pigeonholes: step 2 with the seed's read (390 px)
onboarding-pigeonholes: step 2 after the Gmail trip, the fake inbox read
onboarding-pigeonholes: step 2 after the Gmail trip, the fake inbox read (390 px)
onboarding-connectors: step 3, 0 of 3 connected
onboarding-connectors: step 3, 0 of 3 connected (390 px)
onboarding-autonomy: step 4, "The leash"
onboarding-autonomy: step 4, "The leash" (390 px)
onboarding-done: "All set", "Ami is in the air."
onboarding-done: "All set", "Ami is in the air." (390 px)
inbox: the inbox right after onboarding
inbox: the inbox right after onboarding (390 px)
pigeon
Sign in to Pigeon
Enter your email and we'll send you a link.
Continue with Google
or
Email
Send link
```

### sign-in-expired

*screen.* 



Root classes: `sign-in`.

Built from: Sign-in frame.

**a link that cannot be used (/sign-in#token=…)** (`first-run.html#sign-in-expired`, 1440×1000)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
sign-in: /sign-in, signed out
sign-in: /sign-in, signed out (390 px)
sign-in-sent: "Check your email" after Send link
sign-in-sent: "Check your email" after Send link (390 px)
sign-in-expired: a link that cannot be used (/sign-in#token=…)
sign-in-expired: a link that cannot be used (/sign-in#token=…) (390 px)
onboarding-address: step 1, "Your inbox", nothing entered
onboarding-address: step 1, "Your inbox", nothing entered (390 px)
onboarding-address: Gmail connected, the past mail and the history choice
onboarding-address: Gmail connected, the past mail and the history choice (390 px)
onboarding-pigeonholes: step 2 with the seed's read
onboarding-pigeonholes: step 2 with the seed's read (390 px)
onboarding-pigeonholes: step 2 after the Gmail trip, the fake inbox read
onboarding-pigeonholes: step 2 after the Gmail trip, the fake inbox read (390 px)
onboarding-connectors: step 3, 0 of 3 connected
onboarding-connectors: step 3, 0 of 3 connected (390 px)
onboarding-autonomy: step 4, "The leash"
onboarding-autonomy: step 4, "The leash" (390 px)
onboarding-done: "All set", "Ami is in the air."
onboarding-done: "All set", "Ami is in the air." (390 px)
inbox: the inbox right after onboarding
inbox: the inbox right after onboarding (390 px)
pigeon
That link has expired
Links work once, for 15 minutes. Send a new one.
Continue with Google
or
Email
Send a new link
```

**a link that cannot be used (/sign-in#token=…) (390 px)** (`first-run.html#sign-in-expired-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
sign-in: /sign-in, signed out
sign-in: /sign-in, signed out (390 px)
sign-in-sent: "Check your email" after Send link
sign-in-sent: "Check your email" after Send link (390 px)
sign-in-expired: a link that cannot be used (/sign-in#token=…)
sign-in-expired: a link that cannot be used (/sign-in#token=…) (390 px)
onboarding-address: step 1, "Your inbox", nothing entered
onboarding-address: step 1, "Your inbox", nothing entered (390 px)
onboarding-address: Gmail connected, the past mail and the history choice
onboarding-address: Gmail connected, the past mail and the history choice (390 px)
onboarding-pigeonholes: step 2 with the seed's read
onboarding-pigeonholes: step 2 with the seed's read (390 px)
onboarding-pigeonholes: step 2 after the Gmail trip, the fake inbox read
onboarding-pigeonholes: step 2 after the Gmail trip, the fake inbox read (390 px)
onboarding-connectors: step 3, 0 of 3 connected
onboarding-connectors: step 3, 0 of 3 connected (390 px)
onboarding-autonomy: step 4, "The leash"
onboarding-autonomy: step 4, "The leash" (390 px)
onboarding-done: "All set", "Ami is in the air."
onboarding-done: "All set", "Ami is in the air." (390 px)
inbox: the inbox right after onboarding
inbox: the inbox right after onboarding (390 px)
pigeon
That link has expired
Links work once, for 15 minutes. Send a new one.
Continue with Google
or
Email
Send a new link
```

### sign-in-sent

*screen.* 



Root classes: `sign-in`.

Built from: Sign-in frame.

**"Check your email" after Send link** (`first-run.html#sign-in-sent`, 1440×1000)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
sign-in: /sign-in, signed out
sign-in: /sign-in, signed out (390 px)
sign-in-sent: "Check your email" after Send link
sign-in-sent: "Check your email" after Send link (390 px)
sign-in-expired: a link that cannot be used (/sign-in#token=…)
sign-in-expired: a link that cannot be used (/sign-in#token=…) (390 px)
onboarding-address: step 1, "Your inbox", nothing entered
onboarding-address: step 1, "Your inbox", nothing entered (390 px)
onboarding-address: Gmail connected, the past mail and the history choice
onboarding-address: Gmail connected, the past mail and the history choice (390 px)
onboarding-pigeonholes: step 2 with the seed's read
onboarding-pigeonholes: step 2 with the seed's read (390 px)
onboarding-pigeonholes: step 2 after the Gmail trip, the fake inbox read
onboarding-pigeonholes: step 2 after the Gmail trip, the fake inbox read (390 px)
onboarding-connectors: step 3, 0 of 3 connected
onboarding-connectors: step 3, 0 of 3 connected (390 px)
onboarding-autonomy: step 4, "The leash"
onboarding-autonomy: step 4, "The leash" (390 px)
onboarding-done: "All set", "Ami is in the air."
onboarding-done: "All set", "Ami is in the air." (390 px)
inbox: the inbox right after onboarding
inbox: the inbox right after onboarding (390 px)
pigeon
Check your email
We sent a link to wren.castellanos@birdseed.example. It works once, for 15 minutes.
Use a different email
```

**"Check your email" after Send link (390 px)** (`first-run.html#sign-in-sent-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
sign-in: /sign-in, signed out
sign-in: /sign-in, signed out (390 px)
sign-in-sent: "Check your email" after Send link
sign-in-sent: "Check your email" after Send link (390 px)
sign-in-expired: a link that cannot be used (/sign-in#token=…)
sign-in-expired: a link that cannot be used (/sign-in#token=…) (390 px)
onboarding-address: step 1, "Your inbox", nothing entered
onboarding-address: step 1, "Your inbox", nothing entered (390 px)
onboarding-address: Gmail connected, the past mail and the history choice
onboarding-address: Gmail connected, the past mail and the history choice (390 px)
onboarding-pigeonholes: step 2 with the seed's read
onboarding-pigeonholes: step 2 with the seed's read (390 px)
onboarding-pigeonholes: step 2 after the Gmail trip, the fake inbox read
onboarding-pigeonholes: step 2 after the Gmail trip, the fake inbox read (390 px)
onboarding-connectors: step 3, 0 of 3 connected
onboarding-connectors: step 3, 0 of 3 connected (390 px)
onboarding-autonomy: step 4, "The leash"
onboarding-autonomy: step 4, "The leash" (390 px)
onboarding-done: "All set", "Ami is in the air."
onboarding-done: "All set", "Ami is in the air." (390 px)
inbox: the inbox right after onboarding
inbox: the inbox right after onboarding (390 px)
pigeon
Check your email
We sent a link to wren.castellanos@birdseed.example. It works once, for 15 minutes.
Use a different email
```

## Screens: Site

### site-changelog

*screen.* 



Root classes: `cl-page`.

Built from: Site frame.

**/changelog, signed out** (`visit.html#site-changelog`, 1440×1000)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
site-home: /, signed out
site-home: /, signed out (390 px)
site-home: / signed in, the header's "Open Pigeon"
site-home: / signed in, the header's "Open Pigeon" (390 px)
site-home: the website's menu open (390 px)
site-changelog: /changelog, signed out
site-changelog: /changelog, signed out (390 px)
site-changelog: /changelog signed in
site-changelog: /changelog signed in (390 px)
site-privacy: /privacy, signed out, drawn for dec7
site-privacy: /privacy, signed out, drawn for dec7 (390 px)
site-terms: /terms, signed out, drawn for dec7
site-terms: /terms, signed out, drawn for dec7 (390 px)
site-not-found: a page that isn't there, signed out, drawn for dec7
site-not-found: a page that isn't there, signed out, drawn for dec7 (390 px)
pigeon
Product
Changelog
Sign in
Start free
CHANGELOG
What landed.
Everything we've shipped, newest first. Most of it started as a message from one of you, and we say which.
Nov 29, 2026
Fixed
The chat widget stays on the site that installed it
The chat widget keeps to the host that installed it, so Pigeon's own launcher no longer appears on Pigeon's own pages. A widget you install shows up only where you pointed it.
Nov 27, 2026
New
Sign in with Google, or make an account
You can now start Pigeon with a Google account, and your workspace is ready the moment you do. Email links keep working, so use whichever is faster for you.
Nov 25, 2026
New
Flocks and Return flight
When several customers write in about one problem, Pigeon gathers their messages into a flock with a count and links it to the GitHub issue that tracks the fix. When the issue ships, Return flight writes back to every person in the flock.
Nov 24, 2026
New
Connect Gmail, GitHub, Slack, Stripe and Notion
Gmail brings your support email in, Slack answers your shared channels, GitHub tracks the fix, and Stripe and Notion give Ami the billing facts and the pages it reads before it drafts a reply. Connect them on the Connectors screen.
Nov 23, 2026
New
Ami sorts every message and drafts the first reply
Every message that lands is sorted into a pigeonhole before anyone reads it, and Ami writes the first draft from your docs, your past replies and your connected tools. You choose, pigeonhole by pigeonhole, how much it does alone.
Nov 21, 2026
New
Pigeon is live
Pigeon opened at trypigeon.app today. Sign in with your email, connect a channel, and watch the first messages sort themselves. This changelog is where we say what shipped, and when.
NEXT UP
You decide what lands next.
The Jira connector is ahead with 23 votes. Vote from the Connectors page in your workspace.
See what's in the nest
All birds flying
trypigeon.app
Privacy
Terms
```

**/changelog, signed out (390 px)** (`visit.html#site-changelog-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
site-home: /, signed out
site-home: /, signed out (390 px)
site-home: / signed in, the header's "Open Pigeon"
site-home: / signed in, the header's "Open Pigeon" (390 px)
site-home: the website's menu open (390 px)
site-changelog: /changelog, signed out
site-changelog: /changelog, signed out (390 px)
site-changelog: /changelog signed in
site-changelog: /changelog signed in (390 px)
site-privacy: /privacy, signed out, drawn for dec7
site-privacy: /privacy, signed out, drawn for dec7 (390 px)
site-terms: /terms, signed out, drawn for dec7
site-terms: /terms, signed out, drawn for dec7 (390 px)
site-not-found: a page that isn't there, signed out, drawn for dec7
site-not-found: a page that isn't there, signed out, drawn for dec7 (390 px)
pigeon
Menu
CHANGELOG
What landed.
Everything we've shipped, newest first. Most of it started as a message from one of you, and we say which.
Nov 29, 2026
Fixed
The chat widget stays on the site that installed it
The chat widget keeps to the host that installed it, so Pigeon's own launcher no longer appears on Pigeon's own pages. A widget you install shows up only where you pointed it.
Nov 27, 2026
New
Sign in with Google, or make an account
You can now start Pigeon with a Google account, and your workspace is ready the moment you do. Email links keep working, so use whichever is faster for you.
Nov 25, 2026
New
Flocks and Return flight
When several customers write in about one problem, Pigeon gathers their messages into a flock with a count and links it to the GitHub issue that tracks the fix. When the issue ships, Return flight writes back to every person in the flock.
Nov 24, 2026
New
Connect Gmail, GitHub, Slack, Stripe and Notion
Gmail brings your support email in, Slack answers your shared channels, GitHub tracks the fix, and Stripe and Notion give Ami the billing facts and the pages it reads before it drafts a reply. Connect them on the Connectors screen.
Nov 23, 2026
New
Ami sorts every message and drafts the first reply
Every message that lands is sorted into a pigeonhole before anyone reads it, and Ami writes the first draft from your docs, your past replies and your connected tools. You choose, pigeonhole by pigeonhole, how much it does alone.
Nov 21, 2026
New
Pigeon is live
Pigeon opened at trypigeon.app today. Sign in with your email, connect a channel, and watch the first messages sort themselves. This changelog is where we say what shipped, and when.
NEXT UP
You decide what lands next.
The Jira connector is ahead with 23 votes. Vote from the Connectors page in your workspace.
See what's in the nest
All birds flying
trypigeon.app
Privacy
Terms
```

### site-home

*screen.* 



Root classes: `site-header`.

Built from: Site frame.

**/, signed out** (`visit.html#site-home`, 1440×1000)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
site-home: /, signed out
site-home: /, signed out (390 px)
site-home: / signed in, the header's "Open Pigeon"
site-home: / signed in, the header's "Open Pigeon" (390 px)
site-home: the website's menu open (390 px)
site-changelog: /changelog, signed out
site-changelog: /changelog, signed out (390 px)
site-changelog: /changelog signed in
site-changelog: /changelog signed in (390 px)
site-privacy: /privacy, signed out, drawn for dec7
site-privacy: /privacy, signed out, drawn for dec7 (390 px)
site-terms: /terms, signed out, drawn for dec7
site-terms: /terms, signed out, drawn for dec7 (390 px)
site-not-found: a page that isn't there, signed out, drawn for dec7
site-not-found: a page that isn't there, signed out, drawn for dec7 (390 px)
pigeon
How it works
Flocks
Meet Ami
Connectors
Team
Changelog
Pricing
Sign in
Start free
THE SHARED INBOX FOR SOFTWARE TEAMS
Every message finds its way home.
Pigeon sorts every customer message into the right pigeonhole, drafts the answer, and tells people the moment their fix ships. Your support@ address stops being a rooftop full of birds.
Start free
See Ami at work
Free for your first 100 conversations a month. No card.
JUST LANDED
"I was charged twice this month"
Sorted to Billing. Ami is drafting.
BUG
12
Export fails on Safari
Login loop on mobile
BILLING
7
Charged twice
Need an invoice
HOW-TO
23
Invite a teammate?
Change my email
Where are exports?
REQUESTS
9
Dark mode, please
URGENT
2
Whole team locked out
NEEDS A HUMAN
3
Contract question
KIND WORDS
5
You saved my launch
SHOOED
64
Spam and cold pitches never reach a person.
BUG
/
BILLING
/
HOW-TO
/
FEATURE REQUEST
/
URGENT
/
NEEDS A HUMAN
/
KIND WORDS
/
SHOOED
THE FLIGHT PATH
From "it's broken" to "it's fixed", in four flaps.
01
It lands
Email, chat, and Slack all arrive in one inbox your whole team shares.
02
It's pigeonholed
Every message is sorted on arrival. Nobody files anything by hand, ever again.
03
Ami answers
Ami drafts a reply from your docs and past threads, and checks Stripe, Sentry, and Notion for the facts.
04
Return flight
When the fix ships, everyone who asked hears about it. You don't lift a wing.
FLOCKS
Forty-one emails. One problem.
When many people write in about the same thing, Pigeon gathers them into a flock. Your team sees the problem and how many people it's hurting, with the issue already linked.
Answer the whole flock with one reply.
Rank your roadmap by real people, not loud ones.
Link a flock to an issue and forget about it.
Maria: "Export button does nothing??"
Tobias: "CSV download broken on my Mac"
Aiko: "Can't export since yesterday"
AND 38 MORE, GATHERED INTO
FLOCK IN BUG
41
Export to CSV fails on Safari
Linked to PGN-212
Started Monday
Fix in review
MEET AMI
An agent on exactly as long a leash as you like.
Ami reads your docs, your past replies, and your connected tools before writing a word. You decide, pigeonhole by pigeonhole, how much Ami does alone.
Try the switches. This is the real settings screen, give or take a feather.
Stripe
Linear
GitHub
Slack
Notion
Sentry
Gmail
Ami's autonomy
Settings / Agent
Bug
Draft only
Ask first
Send
Ami sends after one tap of approval.
Billing
Draft only
Ask first
Send
Ami writes a draft and waits for a person to send it.
How-to
Draft only
Ask first
Send
Ami replies on its own and logs what it did.
Feature request
Draft only
Ask first
Send
Ami sends after one tap of approval.
CONNECTORS
Connect the tools your team already uses.
Bring in messages from email and chat, give Ami the billing, docs, and error data it needs to answer, and send bugs to your issue tracker.
Incoming messages
Gmail
Receive and send email from your support address.
Slack
Answer messages from shared customer channels.
Chat widget
Add live chat to your app and help center.
Context for replies
Stripe
Look up charges, plans, and invoices, and issue refunds.
Notion
Answer from your help pages and link to them.
Sentry
Attach the matching error to each bug report.
Coming soon
Issue tracking
Linear
Create an issue from a flock and track its status.
Coming soon
GitHub
Notify customers when the fix is merged.
Coming next: Jira, PagerDuty, HubSpot, and Zendesk import.
View the changelog
RETURN FLIGHT
"We'll let you know when it's fixed." And then you do.
The promise every support team makes and almost nobody keeps. When the linked issue ships, Pigeon writes back to every person in the flock.
From Ami at Pigeon, to 41 people
Thu 9:14
The export bug you reported is fixed
Hi Maria, on Monday you told us the Export button did nothing in Safari. The fix went live a few minutes ago. Thanks for flagging it, and sorry for the wait.
PGN-212 shippedSent automatically
WHY A PIGEON
In 1918 a carrier pigeon named Cher Ami flew one message through gunfire and saved 194 soldiers. Nobody lost the thread. Nobody said "per my last email."
We named our agent after her. The standard is the same: the message gets through, to the one who can act on it.
THE WHOLE FLOCK
Five people in Brooklyn. Yes, that's everyone.
IB
Imani Brooks
CEO, co-founder
Answered 40,000 support emails by hand. Her grandfather raced pigeons in Baltimore.
RM
Rafael Mendes
CTO, co-founder
A decade of email delivery infrastructure. Reads every change before it ships. Hates pagers.
PR
Priya Raman
Founding engineer
Former search engineer who wrote the sorting model. Believes everything deserves a shortcut.
JL
Jonas Lindqvist
Founding designer
Used to design transit maps. Drew Ami in an afternoon and has refined the beak ever since.
DA
Dee Alvarez
Head of customers
Former 911 dispatcher. Runs Pigeon's own support on Pigeon, so the bugs find her first.
PRICING
Cheaper than breadcrumbs.
Fledgling
$0
For teams finding their wings.
100 conversations a month
2 seats
Automatic pigeonholes
Ami drafts, you send
Start free
Flock
MOST TEAMS
$29 per seat, monthly
Everything a growing support team needs.
Unlimited conversations
Flocks and Return flight
Ami with approval or on its own
All six connectors, more coming
Try Flock free for 14 days
Airforce
Let's talk
For companies with rules about birds.
Single sign-on
Data residency
Autonomy policies and audit log
A named human (Dee)
Send us a message
Clear the rooftop.
Point your support@ address at Pigeon and watch the first hundred messages sort themselves.
Start free
All birds flying
trypigeon.app
Privacy
Terms
Made in Brooklyn, 2024
pigeon
```

**/, signed out (390 px)** (`visit.html#site-home-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
site-home: /, signed out
site-home: /, signed out (390 px)
site-home: / signed in, the header's "Open Pigeon"
site-home: / signed in, the header's "Open Pigeon" (390 px)
site-home: the website's menu open (390 px)
site-changelog: /changelog, signed out
site-changelog: /changelog, signed out (390 px)
site-changelog: /changelog signed in
site-changelog: /changelog signed in (390 px)
site-privacy: /privacy, signed out, drawn for dec7
site-privacy: /privacy, signed out, drawn for dec7 (390 px)
site-terms: /terms, signed out, drawn for dec7
site-terms: /terms, signed out, drawn for dec7 (390 px)
site-not-found: a page that isn't there, signed out, drawn for dec7
site-not-found: a page that isn't there, signed out, drawn for dec7 (390 px)
pigeon
Menu
THE SHARED INBOX FOR SOFTWARE TEAMS
Every message finds its way home.
Pigeon sorts every customer message into the right pigeonhole, drafts the answer, and tells people the moment their fix ships. Your support@ address stops being a rooftop full of birds.
Start free
See Ami at work
Free for your first 100 conversations a month. No card.
JUST LANDED
"I was charged twice this month"
Sorted to Billing. Ami is drafting.
BUG
12
Export fails on Safari
Login loop on mobile
BILLING
7
Charged twice
Need an invoice
HOW-TO
23
Invite a teammate?
Change my email
Where are exports?
REQUESTS
9
Dark mode, please
URGENT
2
Whole team locked out
NEEDS A HUMAN
3
Contract question
KIND WORDS
5
You saved my launch
SHOOED
64
Spam and cold pitches never reach a person.
BUG
/
BILLING
/
HOW-TO
/
FEATURE REQUEST
/
URGENT
/
NEEDS A HUMAN
/
KIND WORDS
/
SHOOED
THE FLIGHT PATH
From "it's broken" to "it's fixed", in four flaps.
01
It lands
Email, chat, and Slack all arrive in one inbox your whole team shares.
02
It's pigeonholed
Every message is sorted on arrival. Nobody files anything by hand, ever again.
03
Ami answers
Ami drafts a reply from your docs and past threads, and checks Stripe, Sentry, and Notion for the facts.
04
Return flight
When the fix ships, everyone who asked hears about it. You don't lift a wing.
FLOCKS
Forty-one emails. One problem.
When many people write in about the same thing, Pigeon gathers them into a flock. Your team sees the problem and how many people it's hurting, with the issue already linked.
Answer the whole flock with one reply.
Rank your roadmap by real people, not loud ones.
Link a flock to an issue and forget about it.
Maria: "Export button does nothing??"
Tobias: "CSV download broken on my Mac"
Aiko: "Can't export since yesterday"
AND 38 MORE, GATHERED INTO
FLOCK IN BUG
41
Export to CSV fails on Safari
Linked to PGN-212
Started Monday
Fix in review
MEET AMI
An agent on exactly as long a leash as you like.
Ami reads your docs, your past replies, and your connected tools before writing a word. You decide, pigeonhole by pigeonhole, how much Ami does alone.
Try the switches. This is the real settings screen, give or take a feather.
Stripe
Linear
GitHub
Slack
Notion
Sentry
Gmail
Ami's autonomy
Settings / Agent
Bug
Draft only
Ask first
Send
Ami sends after one tap of approval.
Billing
Draft only
Ask first
Send
Ami writes a draft and waits for a person to send it.
How-to
Draft only
Ask first
Send
Ami replies on its own and logs what it did.
Feature request
Draft only
Ask first
Send
Ami sends after one tap of approval.
CONNECTORS
Connect the tools your team already uses.
Bring in messages from email and chat, give Ami the billing, docs, and error data it needs to answer, and send bugs to your issue tracker.
Incoming messages
Gmail
Receive and send email from your support address.
Slack
Answer messages from shared customer channels.
Chat widget
Add live chat to your app and help center.
Context for replies
Stripe
Look up charges, plans, and invoices, and issue refunds.
Notion
Answer from your help pages and link to them.
Sentry
Attach the matching error to each bug report.
Coming soon
Issue tracking
Linear
Create an issue from a flock and track its status.
Coming soon
GitHub
Notify customers when the fix is merged.
Coming next: Jira, PagerDuty, HubSpot, and Zendesk import.
View the changelog
RETURN FLIGHT
"We'll let you know when it's fixed." And then you do.
The promise every support team makes and almost nobody keeps. When the linked issue ships, Pigeon writes back to every person in the flock.
From Ami at Pigeon, to 41 people
Thu 9:14
The export bug you reported is fixed
Hi Maria, on Monday you told us the Export button did nothing in Safari. The fix went live a few minutes ago. Thanks for flagging it, and sorry for the wait.
PGN-212 shippedSent automatically
WHY A PIGEON
In 1918 a carrier pigeon named Cher Ami flew one message through gunfire and saved 194 soldiers. Nobody lost the thread. Nobody said "per my last email."
We named our agent after her. The standard is the same: the message gets through, to the one who can act on it.
THE WHOLE FLOCK
Five people in Brooklyn. Yes, that's everyone.
IB
Imani Brooks
CEO, co-founder
Answered 40,000 support emails by hand. Her grandfather raced pigeons in Baltimore.
RM
Rafael Mendes
CTO, co-founder
A decade of email delivery infrastructure. Reads every change before it ships. Hates pagers.
PR
Priya Raman
Founding engineer
Former search engineer who wrote the sorting model. Believes everything deserves a shortcut.
JL
Jonas Lindqvist
Founding designer
Used to design transit maps. Drew Ami in an afternoon and has refined the beak ever since.
DA
Dee Alvarez
Head of customers
Former 911 dispatcher. Runs Pigeon's own support on Pigeon, so the bugs find her first.
PRICING
Cheaper than breadcrumbs.
Fledgling
$0
For teams finding their wings.
100 conversations a month
2 seats
Automatic pigeonholes
Ami drafts, you send
Start free
Flock
MOST TEAMS
$29 per seat, monthly
Everything a growing support team needs.
Unlimited conversations
Flocks and Return flight
Ami with approval or on its own
All six connectors, more coming
Try Flock free for 14 days
Airforce
Let's talk
For companies with rules about birds.
Single sign-on
Data residency
Autonomy policies and audit log
A named human (Dee)
Send us a message
Clear the rooftop.
Point your support@ address at Pigeon and watch the first hundred messages sort themselves.
Start free
All birds flying
trypigeon.app
Privacy
Terms
Made in Brooklyn, 2024
pigeon
```

### site-not-found

*screen.* 



Root classes: `cl-page`.

Built from: Site frame.

**a page that isn't there, signed out, drawn for dec7** (`visit.html#site-not-found`, 1440×1000)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
site-home: /, signed out
site-home: /, signed out (390 px)
site-home: / signed in, the header's "Open Pigeon"
site-home: / signed in, the header's "Open Pigeon" (390 px)
site-home: the website's menu open (390 px)
site-changelog: /changelog, signed out
site-changelog: /changelog, signed out (390 px)
site-changelog: /changelog signed in
site-changelog: /changelog signed in (390 px)
site-privacy: /privacy, signed out, drawn for dec7
site-privacy: /privacy, signed out, drawn for dec7 (390 px)
site-terms: /terms, signed out, drawn for dec7
site-terms: /terms, signed out, drawn for dec7 (390 px)
site-not-found: a page that isn't there, signed out, drawn for dec7
site-not-found: a page that isn't there, signed out, drawn for dec7 (390 px)
pigeon
Product
Changelog
Sign in
Start free
404
This page flew off.
The link may be old, or the page moved. Try the home page or see what's new.
Go to the home page
See the changelog
All birds flying
trypigeon.app
Privacy
Terms
```

**a page that isn't there, signed out, drawn for dec7 (390 px)** (`visit.html#site-not-found-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
site-home: /, signed out
site-home: /, signed out (390 px)
site-home: / signed in, the header's "Open Pigeon"
site-home: / signed in, the header's "Open Pigeon" (390 px)
site-home: the website's menu open (390 px)
site-changelog: /changelog, signed out
site-changelog: /changelog, signed out (390 px)
site-changelog: /changelog signed in
site-changelog: /changelog signed in (390 px)
site-privacy: /privacy, signed out, drawn for dec7
site-privacy: /privacy, signed out, drawn for dec7 (390 px)
site-terms: /terms, signed out, drawn for dec7
site-terms: /terms, signed out, drawn for dec7 (390 px)
site-not-found: a page that isn't there, signed out, drawn for dec7
site-not-found: a page that isn't there, signed out, drawn for dec7 (390 px)
pigeon
Menu
404
This page flew off.
The link may be old, or the page moved. Try the home page or see what's new.
Go to the home page
See the changelog
All birds flying
trypigeon.app
Privacy
Terms
```

### site-privacy

*screen.* 



Root classes: `cl-page`.

Built from: Site frame.

**/privacy, signed out, drawn for dec7** (`visit.html#site-privacy`, 1440×1000)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
site-home: /, signed out
site-home: /, signed out (390 px)
site-home: / signed in, the header's "Open Pigeon"
site-home: / signed in, the header's "Open Pigeon" (390 px)
site-home: the website's menu open (390 px)
site-changelog: /changelog, signed out
site-changelog: /changelog, signed out (390 px)
site-changelog: /changelog signed in
site-changelog: /changelog signed in (390 px)
site-privacy: /privacy, signed out, drawn for dec7
site-privacy: /privacy, signed out, drawn for dec7 (390 px)
site-terms: /terms, signed out, drawn for dec7
site-terms: /terms, signed out, drawn for dec7 (390 px)
site-not-found: a page that isn't there, signed out, drawn for dec7
site-not-found: a page that isn't there, signed out, drawn for dec7 (390 px)
pigeon
Product
Changelog
Sign in
Start free
PRIVACY
Your data, plainly.
What Pigeon keeps, why it keeps it, and how to make it go away. Last updated Dec 7, 2026.
What Pigeon keeps
The accounts of the people on your team: their names, email addresses and what they do in the workspace.
Your customers' messages: every email, chat and Slack message that reaches your workspace, and the replies your team and Ami send.
What your connectors let it read: issues from GitHub, payments and plans from Stripe, pages from Notion, and the mail and channels you point at Pigeon. It reads only what you connect, and you can disconnect any of them at any time.
Your card is held by our payment provider. Pigeon never receives or stores the card number.
What we use it for
Your customers' data is used only to run your workspace: to sort messages, draft replies and tell people when their fix ships. It is never used to train models, and it is never sold.
How long we keep it
For as long as your workspace is open. Messages stay until your team deletes them or deletes the workspace. When a workspace is deleted, everything in it is erased within 30 days, backups included.
Deleting a workspace
The workspace owner writes to privacy@trypigeon.app from the owner's email address. We confirm by reply, then delete the workspace, its accounts, its messages and its connector data.
Questions
Write to privacy@trypigeon.app. A person reads every message and answers within two working days.
All birds flying
trypigeon.app
Privacy
Terms
```

**/privacy, signed out, drawn for dec7 (390 px)** (`visit.html#site-privacy-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
site-home: /, signed out
site-home: /, signed out (390 px)
site-home: / signed in, the header's "Open Pigeon"
site-home: / signed in, the header's "Open Pigeon" (390 px)
site-home: the website's menu open (390 px)
site-changelog: /changelog, signed out
site-changelog: /changelog, signed out (390 px)
site-changelog: /changelog signed in
site-changelog: /changelog signed in (390 px)
site-privacy: /privacy, signed out, drawn for dec7
site-privacy: /privacy, signed out, drawn for dec7 (390 px)
site-terms: /terms, signed out, drawn for dec7
site-terms: /terms, signed out, drawn for dec7 (390 px)
site-not-found: a page that isn't there, signed out, drawn for dec7
site-not-found: a page that isn't there, signed out, drawn for dec7 (390 px)
pigeon
Menu
PRIVACY
Your data, plainly.
What Pigeon keeps, why it keeps it, and how to make it go away. Last updated Dec 7, 2026.
What Pigeon keeps
The accounts of the people on your team: their names, email addresses and what they do in the workspace.
Your customers' messages: every email, chat and Slack message that reaches your workspace, and the replies your team and Ami send.
What your connectors let it read: issues from GitHub, payments and plans from Stripe, pages from Notion, and the mail and channels you point at Pigeon. It reads only what you connect, and you can disconnect any of them at any time.
Your card is held by our payment provider. Pigeon never receives or stores the card number.
What we use it for
Your customers' data is used only to run your workspace: to sort messages, draft replies and tell people when their fix ships. It is never used to train models, and it is never sold.
How long we keep it
For as long as your workspace is open. Messages stay until your team deletes them or deletes the workspace. When a workspace is deleted, everything in it is erased within 30 days, backups included.
Deleting a workspace
The workspace owner writes to privacy@trypigeon.app from the owner's email address. We confirm by reply, then delete the workspace, its accounts, its messages and its connector data.
Questions
Write to privacy@trypigeon.app. A person reads every message and answers within two working days.
All birds flying
trypigeon.app
Privacy
Terms
```

### site-terms

*screen.* 



Root classes: `cl-page`.

Built from: Site frame.

**/terms, signed out, drawn for dec7** (`visit.html#site-terms`, 1440×1000)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
site-home: /, signed out
site-home: /, signed out (390 px)
site-home: / signed in, the header's "Open Pigeon"
site-home: / signed in, the header's "Open Pigeon" (390 px)
site-home: the website's menu open (390 px)
site-changelog: /changelog, signed out
site-changelog: /changelog, signed out (390 px)
site-changelog: /changelog signed in
site-changelog: /changelog signed in (390 px)
site-privacy: /privacy, signed out, drawn for dec7
site-privacy: /privacy, signed out, drawn for dec7 (390 px)
site-terms: /terms, signed out, drawn for dec7
site-terms: /terms, signed out, drawn for dec7 (390 px)
site-not-found: a page that isn't there, signed out, drawn for dec7
site-not-found: a page that isn't there, signed out, drawn for dec7 (390 px)
pigeon
Product
Changelog
Sign in
Start free
TERMS
The short version.
What you get, what it costs, and how to leave. Last updated Dec 7, 2026.
Plans and prices
Fledgling is $0: 100 conversations a month and 2 seats, with automatic pigeonholes and drafts from Ami that you send.
Flock is $29 per seat, monthly: unlimited conversations, flocks and Return flight, Ami with approval or on its own, and all six connectors.
Airforce is priced with you, for companies that need single sign-on, data residency, autonomy policies and an audit log. Let's talk.
The free trial
Every workspace can try Flock free for 14 days, once, with no card. Three days before the trial ends, the owner gets an email. If no card is added, the workspace goes back to Fledgling. Nothing is deleted and no message is lost.
Canceling
The workspace owner can cancel from Billing at any time. Flock runs to the end of the month you've paid for, then the workspace moves to Fledgling. We don't charge for part of a month after you cancel.
Fair use
Unlimited means unlimited for a real support team. Don't use Pigeon to send bulk mail or messages nobody asked for, and don't try to get into a workspace that isn't yours. If something looks wrong, we'll write to the owner before we do anything.
Your data is yours
Your team owns its workspace and everything in it. We use it only to run Pigeon for you, as the Privacy page says, and you can ask us to delete it at any time.
Questions
Write to hello@trypigeon.app. A person answers.
All birds flying
trypigeon.app
Privacy
Terms
```

**/terms, signed out, drawn for dec7 (390 px)** (`visit.html#site-terms-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
site-home: /, signed out
site-home: /, signed out (390 px)
site-home: / signed in, the header's "Open Pigeon"
site-home: / signed in, the header's "Open Pigeon" (390 px)
site-home: the website's menu open (390 px)
site-changelog: /changelog, signed out
site-changelog: /changelog, signed out (390 px)
site-changelog: /changelog signed in
site-changelog: /changelog signed in (390 px)
site-privacy: /privacy, signed out, drawn for dec7
site-privacy: /privacy, signed out, drawn for dec7 (390 px)
site-terms: /terms, signed out, drawn for dec7
site-terms: /terms, signed out, drawn for dec7 (390 px)
site-not-found: a page that isn't there, signed out, drawn for dec7
site-not-found: a page that isn't there, signed out, drawn for dec7 (390 px)
pigeon
Menu
TERMS
The short version.
What you get, what it costs, and how to leave. Last updated Dec 7, 2026.
Plans and prices
Fledgling is $0: 100 conversations a month and 2 seats, with automatic pigeonholes and drafts from Ami that you send.
Flock is $29 per seat, monthly: unlimited conversations, flocks and Return flight, Ami with approval or on its own, and all six connectors.
Airforce is priced with you, for companies that need single sign-on, data residency, autonomy policies and an audit log. Let's talk.
The free trial
Every workspace can try Flock free for 14 days, once, with no card. Three days before the trial ends, the owner gets an email. If no card is added, the workspace goes back to Fledgling. Nothing is deleted and no message is lost.
Canceling
The workspace owner can cancel from Billing at any time. Flock runs to the end of the month you've paid for, then the workspace moves to Fledgling. We don't charge for part of a month after you cancel.
Fair use
Unlimited means unlimited for a real support team. Don't use Pigeon to send bulk mail or messages nobody asked for, and don't try to get into a workspace that isn't yours. If something looks wrong, we'll write to the owner before we do anything.
Your data is yours
Your team owns its workspace and everything in it. We use it only to run Pigeon for you, as the Privacy page says, and you can ask us to delete it at any time.
Questions
Write to hello@trypigeon.app. A person answers.
All birds flying
trypigeon.app
Privacy
Terms
```

## Screens: Team

### team

*screen.* 



Root classes: `pg-shell`.

Built from: App shell.

**/team, the team and the invitations** (`team.html#team`, 1440×1000)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
team: /team, the team and the invitations
team: /team, the team and the invitations (390 px)
team: on Flock, inviting adds a seat, the price before sending (drawn for billing)
team: on Flock, inviting adds a seat, the price before sending (drawn for billing) (390 px)
team: on Fledgling, a third person refused (drawn for billing)
team: on Fledgling, a third person refused (drawn for billing) (390 px)
team: invitation sent to new@birdseed.example, listed as sent just now, drawn for dec7
team: invitation sent to new@birdseed.example, listed as sent just now, drawn for dec7 (390 px)
team: inviting someone already on the team, refused, drawn for dec7
team: inviting someone already on the team, refused, drawn for dec7 (390 px)
team: an address that isn't an email, refused, drawn for dec7
team: an address that isn't an email, refused, drawn for dec7 (390 px)
team: Kwame's view as a teammate, inviting still works, drawn for dec7
team: Kwame's view as a teammate, inviting still works, drawn for dec7 (390 px)
invite-accept: the invitation link, signed out, Join Bird Seed on Pigeon, drawn for dec7
invite-accept: the invitation link, signed out, Join Bird Seed on Pigeon, drawn for dec7 (390 px)
invite-expired: an invitation that was used or has expired, drawn for dec7
invite-expired: an invitation that was used or has expired, drawn for dec7 (390 px)
Skip to content
pigeon
Inbox
61
Flocks
3
Ami
6 drafts
Connectors
6 of 6
PIGEONHOLES
Edit
Bug
12
Billing
7
How-to
23
Feature request
9
Urgent
2
Needs a human
3
Kind words
5
Shooed
64
+
New pigeonhole
Feedback
0
WC
Wren Castellanos
Head of customers
Team
WC
Wren Castellanos
Head of customers
wren.castellanos@birdseed.example
MA
Marisol Achterberg
CEO, co-founder
marisol.achterberg@birdseed.example
IH
Ingrid Halvorsen
CTO, co-founder
ingrid.halvorsen@birdseed.example
KO
Kwame Oyelaran
Founding engineer
kwame.oyelaran@birdseed.example
TB
Teo Banks
Founding designer
teo.banks@birdseed.example
Invite a colleague
They get an email and join with one click.
Email
Send invite
Invitations
Nobody is invited yet.
```

**on Flock, inviting adds a seat, the price before sending (drawn for billing) (390 px)** (`team.html#team-invite-flock-phone`, 390×844)

```text
Saved from the live app at 0c4728db, not drawn. One state shows at a time:
team: /team, the team and the invitations
team: /team, the team and the invitations (390 px)
team: on Flock, inviting adds a seat, the price before sending (drawn for billing)
team: on Flock, inviting adds a seat, the price before sending (drawn for billing) (390 px)
team: on Fledgling, a third person refused (drawn for billing)
team: on Fledgling, a third person refused (drawn for billing) (390 px)
team: invitation sent to new@birdseed.example, listed as sent just now, drawn for dec7
team: invitation sent to new@birdseed.example, listed as sent just now, drawn for dec7 (390 px)
team: inviting someone already on the team, refused, drawn for dec7
team: inviting someone already on the team, refused, drawn for dec7 (390 px)
team: an address that isn't an email, refused, drawn for dec7
team: an address that isn't an email, refused, drawn for dec7 (390 px)
team: Kwame's view as a teammate, inviting still works, drawn for dec7
team: Kwame's view as a teammate, inviting still works, drawn for dec7 (390 px)
invite-accept: the invitation link, signed out, Join Bird Seed on Pigeon, drawn for dec7
invite-accept: the invitation link, signed out, Join Bird Seed on Pigeon, drawn for dec7 (390 px)
invite-expired: an invitation that was used or has expired, drawn for dec7
invite-expired: an invitation that was used or has expired, drawn for dec7 (390 px)
Skip to content
Pages
Team
WC
Wren Castellanos
Head of customers
wren.castellanos@birdseed.example
MA
Marisol Achterberg
CEO, co-founder
marisol.achterberg@birdseed.example
IH
Ingrid Halvorsen
CTO, co-founder
ingrid.halvorsen@birdseed.example
KO
Kwame Oyelaran
Founding engineer
kwame.oyelaran@birdseed.example
TB
Teo Banks
Founding designer
teo.banks@birdseed.example
Invite a colleague
They get an email and join with one click.
Email
Adds a seat when they join: $29.00 a month more, $174.00 a month in all.
Send invite
Invitations
Nobody is invited yet.
Find
conversations, messages, pages
Menu
```
