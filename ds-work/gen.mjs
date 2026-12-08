import fs from 'node:fs'
import path from 'node:path'
import url from 'node:url'

// All ds-work files live next to this script, so generation runs from any checkout.
const HERE = path.dirname(url.fileURLToPath(import.meta.url))

const states = JSON.parse(fs.readFileSync(path.join(HERE, 'states.json'), 'utf8'))

const A = 'answer.html', B = 'billing.html', C = 'connect.html', CU = 'customer.html',
  E = 'emails.html', F = 'first-run.html', FL = 'flock.html', H = 'handoff.html',
  T = 'team.html', TU = 'tune.html', V = 'visit.html'

const s = (file, state, selector, nth, caption, story, extra = {}) =>
  ({ file, state, selector, nth, caption, story, ...extra })

const things = []

// ---------- COMPONENTS ----------
things.push(
  {
    id: 'button', kind: 'component', name: 'Button', type: 'button',
    use: 'Every action. The plain filled style for the one main action on a screen, secondary for the rest, quiet for minor actions.',
    rules: 'One filled (primary) button per screen. Destructive actions only inside a confirm dialog.',
    a11y: 'A native button (or link styled as one) labelled by its words or aria-label; Enter and Space activate it; the focus ring comes from --focus-ring.',
    props: { tone: ['primary', 'secondary', 'quiet'], size: ['md', 'lg', 'sm'] },
    samples: [
      s(A, 'inbox', '.pg-btn', 1, 'Filled, the screen\'s one primary action', 'Filled', { props: { tone: 'primary' } }),
      s(A, 'inbox', '.pg-btn--secondary', 0, 'Secondary', 'Secondary', { props: { tone: 'secondary', size: 'md' } }),
      s(TU, 'ami', '.pg-btn--quiet', 0, 'Quiet, inside a card', 'Quiet', { props: { tone: 'quiet' } }),
      s(F, 'sign-in', '.pg-btn--lg', 0, 'Large, for auth forms', 'Large', { props: { tone: 'primary', size: 'lg' } }),
      s(TU, 'ami', '.pg-btn--sm', 0, 'Small, in a card row', 'Small', { props: { tone: 'secondary', size: 'sm' } }),
    ],
  },
  {
    id: 'chip', kind: 'component', name: 'Chip', type: 'chip',
    use: 'A short status in words, on rows, messages and cards.',
    rules: 'Status is in words, never color alone. Sentence case.',
    a11y: 'Plain text (or a link) read as one short phrase; color carries no meaning on its own.',
    props: { tone: ['neutral', 'violet', 'green', 'solid'] },
    samples: [
      s(A, 'inbox', '.pg-chip', 0, 'Neutral', 'Neutral', { props: { tone: 'neutral' } }),
      s(A, 'inbox', '.pg-chip--violet', 0, 'Violet, Ami is waiting for a person', 'Violet', { props: { tone: 'violet' } }),
      s(A, 'inbox', '.pg-chip--green', 0, 'Green, sent alone', 'Green', { props: { tone: 'green' } }),
      s(A, 'inbox', '.pg-chip--solid', 0, 'Solid, handed to a person', 'Solid', { props: { tone: 'solid' } }),
    ],
  },
  {
    id: 'marker', kind: 'component', name: 'Marker', type: 'chip',
    use: 'The 10 px round dot that colors a pigeonhole, on sidebar items and conversation rows.',
    rules: 'Each pigeonhole keeps one marker color everywhere it appears.',
    a11y: 'aria-hidden decoration; the pigeonhole name carries the meaning.',
    props: { kind: ['bug', 'billing', 'how-to', 'feature-request', 'urgent', 'shooed'] },
    samples: [
      s(TU, 'ami', '.pg-side-item--hole .pg-marker', 0, 'In the sidebar, on ink', 'OnInk', { props: { kind: 'bug' } }),
      s(A, 'inbox', '.pg-marker', 0, 'On a conversation row', 'OnRow', { props: { kind: 'bug' } }),
    ],
  },
  {
    id: 'field', kind: 'component', name: 'Field', type: 'text-input',
    use: 'A labelled text input, on forms and settings pages.',
    rules: 'The label sits above the input. An error replaces the hint with one line that says what to do.',
    a11y: 'A real <label> for the input; the error is tied to the input with aria-describedby and announces with it.',
    props: { state: ['default', 'error'] },
    samples: [
      s(C, 'connector-manage-chat-widget', '.pg-field', 0, 'Labelled text field', 'Default', { props: { state: 'default' } }),
      s(TU, 'ami-rule-too-long', '.pg-field:has(.pg-field-error)', 0, 'Field with an error', 'Error', { props: { state: 'error' } }),
    ],
  },
  {
    id: 'select', kind: 'component', name: 'Select', type: 'select',
    use: 'Choosing one person or option from a short list.',
    rules: 'Options are people or Pigeon settings, never raw IDs.',
    a11y: 'A native select with a visible label; arrow keys move through options.',
    samples: [
      s(TU, 'pigeonhole-edit', '.pg-select', 0, 'Choosing the pigeonhole owner', 'Default'),
    ],
  },
  {
    id: 'switch', kind: 'component', name: 'Switch', type: 'switch',
    use: 'One setting that is on or off, such as Return flight or Pause Ami.',
    rules: 'A switch changes something immediately; a row explains what it does.',
    a11y: 'role="switch" with aria-checked; the row text labels it; Space toggles.',
    props: { checked: 'boolean' },
    samples: [
      s(FL, 'flock', '.pg-switch', 0, 'On: Return flight armed', 'On', { props: { checked: true } }),
      s(FL, 'flock-return-flight-off', '.pg-switch', 0, 'Off', 'Off', { props: { checked: false } }),
    ],
  },
  {
    id: 'segmented', kind: 'component', name: 'Segmented', type: 'segmented',
    use: 'Choosing between two or three visible options, such as how to connect Stripe.',
    rules: 'Two or three options only; more belongs in a select.',
    a11y: 'aria-pressed on each segment; the group is one labelled control.',
    samples: [
      s(C, 'connector-permission-stripe', '.pg-seg', 0, 'Choosing how to connect', 'Default'),
    ],
  },
  {
    id: 'filter', kind: 'component', name: 'Filter pill', type: 'chip',
    use: 'One queue filter above the conversation list.',
    rules: 'Filters sit in one row above the list; the pressed one is the current filter.',
    a11y: 'aria-pressed marks the active filter; each pill is a button with clear words.',
    props: { pressed: 'boolean' },
    samples: [
      s(A, 'inbox', '.pg-filter', 0, 'Pressed, the current filter', 'Pressed', { props: { pressed: true } }),
      s(A, 'inbox', '.pg-filter', 1, 'Unpressed', 'Unpressed', { props: { pressed: false } }),
    ],
  },
  {
    id: 'dialog', kind: 'component', name: 'Dialog', type: 'dialog',
    use: 'A confirm, a form or Find, centered over the page.',
    rules: 'Destructive actions live in a dialog that says what will happen. One filled button per dialog.',
    a11y: 'role="dialog" with a title; focus moves in on open and returns on close; Escape closes.',
    samples: [
      s(B, 'billing-cancel', '.pg-dialog', 0, 'Confirm cancel, with the destructive action', 'Confirm'),
      s(A, 'find-phone', '.pg-dialog', 0, 'Find on the phone', 'PhoneFind'),
    ],
  },
  {
    id: 'sheet', kind: 'component', name: 'Sheet', type: 'sheet',
    use: 'A phone menu (snooze, move, pages) rising from the bottom.',
    rules: 'Sheets are a phone pattern; the same actions sit in a dialog or menu on desktop.',
    a11y: 'role="dialog" with a title and a labelled close button; focus is trapped while open.',
    samples: [
      s(A, 'inbox-snooze-phone', '.pg-phone-sheet', 0, 'Snooze choices', 'Snooze'),
    ],
  },
  {
    id: 'menu', kind: 'component', name: 'Menu', type: 'menu',
    use: 'A short list of actions from a trigger, such as snooze or the account menu.',
    rules: 'Items are verbs or places, with a sublabel only when it adds meaning.',
    a11y: 'The trigger has aria-haspopup="menu" and aria-expanded; arrow keys move, Escape closes.',
    samples: [
      s(TU, 'account-menu', '.pg-menu', 0, 'The account menu', 'Account'),
      s(A, 'inbox-snooze', '.pg-menu', 0, 'Snooze choices', 'Snooze'),
    ],
  },
  {
    id: 'notice', kind: 'component', name: 'Notice', type: 'notice',
    use: 'A short message inside a page or card, such as a bad API key.',
    rules: 'One line of what happened, one of what to do next.',
    a11y: 'Read as one block; errors use a role that announces.',
    samples: [
      s(C, 'connector-slack-refused', '.pg-notice', 0, 'Slack refused the connection', 'Error'),
    ],
  },
  {
    id: 'banner', kind: 'component', name: 'Banner', type: 'notice',
    use: 'A page-wide message at the top of the content, such as a trial ending.',
    rules: 'A banner names the state and gives one action; it never blocks the page.',
    a11y: 'The first thing read after the page title; announced as a status.',
    samples: [
      s(B, 'billing-card-added', '.pg-banner', 0, 'Card added, drawn for billing', 'LimitNear'),
      s(B, 'billing-fledgling', '.pg-banner', 0, 'The Fledgling conversation count banner', 'CountBanner'),
    ],
  },
  {
    id: 'toast', kind: 'component', name: 'Toast', type: 'toast',
    use: 'Confirming a sent update, with Undo when it can be undone.',
    rules: 'One sentence. If the action can be undone, Undo sits in the toast.',
    a11y: 'Announced politely; Undo is a real button.',
    samples: [
      s(FL, 'flock-update-sent', '.pg-toast', 0, 'Update sent', 'Sent'),
      s(TU, 'ami-rule-removed', '.pg-toast', 0, 'Sent, with Undo', 'Undo'),
    ],
  },
  {
    id: 'card', kind: 'component', name: 'Card', type: 'card',
    use: 'A bordered surface grouping one thing: a message, a form section, a fact set.',
    rules: 'No shadows, no gradients; a card separates with a border. On ink it switches to the on-ink palette.',
    a11y: 'A section with a heading when it groups a topic.',
    props: { surface: ['default', 'strong', 'wash', 'message', 'on-ink'] },
    samples: [
      s(TU, 'ami', '.pg-card--strong', 0, 'Strong, an emphasized section', 'Strong', { props: { surface: 'strong' } }),
      s(TU, 'ami', '.pg-card--wash', 0, 'Wash, a violet tinted section', 'Wash', { props: { surface: 'wash' } }),
      s(A, 'inbox', '.pg-card--message', 0, 'Message card in the thread', 'Message', { props: { surface: 'message' } }),
      s(B, 'billing', '.pg-card--ink', 0, 'On ink', 'OnInk', { props: { surface: 'on-ink' } }),
      s(TU, 'ami', '.pg-card', 0, 'Default', 'Default', { props: { surface: 'default' } }),
    ],
  },
  {
    id: 'avatar', kind: 'component', name: 'Avatar', type: 'avatar',
    use: 'A person\'s initials in a colored circle.',
    rules: 'Initials, never photos. The color pair is set per person.',
    a11y: 'aria-hidden when the name is beside it; labelled with the name when alone.',
    samples: [
      s(A, 'inbox', '.pg-av', 0, 'In the conversation', 'Default'),
    ],
  },
  {
    id: 'account-trigger', kind: 'component', name: 'Account trigger', type: 'menu',
    use: 'The person and their role at the foot of the sidebar; opens the account menu.',
    rules: 'Sits at the very foot of the sidebar, on ink.',
    a11y: 'aria-label with the name and "account menu"; aria-expanded when open.',
    samples: [
      s(A, 'inbox', '.pg-me', 0, 'Wren, on ink', 'Default'),
    ],
  },
  {
    id: 'stat', kind: 'component', name: 'Stat', type: 'stat',
    use: 'One number and what it counts, in a row of stats.',
    rules: 'The number is big; the label says what it counts, in words.',
    a11y: 'Read as "38 answered alone today" from its parts.',
    props: { tone: ['default', 'on-ink'] },
    samples: [
      s(TU, 'ami', '.pg-stat--ink', 0, 'On ink', 'OnInk', { props: { tone: 'on-ink' } }),
      s(B, 'billing', '.pg-stat', 0, 'Default', 'Default', { props: { tone: 'default' } }),
    ],
  },
  {
    id: 'tile', kind: 'component', name: 'Tile', type: 'card',
    use: 'One connector or link, with its mark, name and one line.',
    rules: 'The mark is the brand\'s own; the line says what the connector does.',
    a11y: 'The name is the accessible name; state is in words.',
    samples: [
      s(C, 'connectors', '.pg-tile', 0, 'A connected connector', 'Default'),
      s(F, 'onboarding-connectors', '.pg-tile', 0, 'Choosing connectors in onboarding', 'Onboarding'),
    ],
  },
  {
    id: 'empty-state', kind: 'component', name: 'Empty state', type: 'empty-state',
    use: 'A queue or page with nothing in it.',
    rules: 'Say what is empty in a sentence, then give the one next action.',
    a11y: 'A heading and a line; the action is a real button.',
    samples: [
      s(A, 'inbox-empty-queue', '.pg-empty', 0, 'The queue is empty', 'QueueEmpty'),
      s(A, 'app-not-found', '.pg-empty', 0, 'A page that is not here', 'NotFound'),
    ],
  },
  {
    id: 'link', kind: 'component', name: 'Link', type: 'link',
    use: 'A violet in-text link.',
    rules: 'Links say where they go; never "click here".',
    a11y: 'Real <a> with an href; focus ring from --focus-ring.',
    samples: [
      s(A, 'inbox-pigeonhole', '.pg-link', 0, 'Help link in the conversation', 'Default'),
    ],
  },
  {
    id: 'skip-link', kind: 'component', name: 'Skip link', type: 'skip-link',
    use: 'The first focusable thing on every signed-in page.',
    rules: 'Visible only on focus; jumps to the main content.',
    a11y: 'A real anchor to #main; focus:true sample shows its focus state.',
    samples: [
      s(A, 'inbox', '.pg-skip', 0, 'On keyboard focus', 'Focused', { focus: true }),
    ],
  },
  {
    id: 'brand', kind: 'component', name: 'Brand', type: 'chip',
    use: 'The pigeon mark and wordmark, wherever Pigeon introduces itself.',
    rules: 'The mark draws with ground/ink/orange tokens so it works on ink and on paper.',
    a11y: 'Linked to the inbox with an aria-label; the mark is aria-hidden.',
    samples: [
      s(A, 'inbox', '.pg-brand', 0, 'On ink, in the sidebar', 'OnInk'),
      s(V, 'site-home', '.pg-brand', 0, 'On paper, on the site', 'OnPaper'),
    ],
  },
)

// ---------- PATTERNS ----------
things.push(
  {
    id: 'list-row', kind: 'pattern', name: 'Conversation row', group: 'Inbox', type: 'list-row',
    use: 'One conversation in the queue.',
    rules: 'Time in mono, subject bold, one-line snippet that truncates; the open row carries aria-current.',
    a11y: 'A link row with aria-label "name, time, subject"; aria-current on the open row.',
    parts: ['marker', 'chip', 'avatar'],
    props: { state: ['open', 'unread'] },
    samples: [
      s(A, 'inbox', '.pg-row', 0, 'The open row', 'Open', { props: { state: 'open' } }),
      s(A, 'inbox', '.pg-row', 2, 'A waiting row', 'Waiting', { props: { state: 'unread' } }),
      s(A, 'inbox-phone', '.pg-row', 0, 'Phone row', 'Phone', { props: { state: 'open' } }),
    ],
  },
  {
    id: 'queue', kind: 'pattern', name: 'Conversation list', group: 'Inbox', type: 'list-row',
    use: 'The list column: title, filters, rows, show more.',
    rules: 'Filters in one row; rows truncate; Show more pages instead of scrolling forever.',
    a11y: 'A labelled list; the count is in words.',
    parts: ['list-row', 'filter', 'empty-state'],
    props: { state: ['filled', 'empty'] },
    samples: [
      s(A, 'inbox', '.pg-queue', 0, 'Filled', 'Filled', { props: { state: 'filled' } }),
      s(A, 'inbox-empty-queue', '.pg-queue', 0, 'Empty', 'Empty', { props: { state: 'empty' } }),
      s(A, 'inbox-phone', '.pg-queue', 0, 'Phone list', 'Phone', { props: { state: 'filled' } }),
    ],
  },
  {
    id: 'message', kind: 'pattern', name: 'Thread message', group: 'Inbox', type: 'card',
    use: 'One message inside the conversation thread.',
    rules: 'Who wrote it and when sit above the words; Ami\'s messages carry the violet treatment.',
    a11y: 'Author and time are read before the body.',
    parts: ['chip', 'avatar'],
    samples: [
      s(A, 'inbox', '.pg-msg', 0, 'Ami\'s reply in the thread', 'Ami'),
    ],
  },
  {
    id: 'composer', kind: 'pattern', name: 'Composer', group: 'Inbox', type: 'text-input',
    use: 'Writing a reply or a flock update.',
    rules: 'Says who it sends as; one filled button to send.',
    a11y: 'A labelled textarea; the send button states its action.',
    parts: ['button', 'field', 'notice'],
    samples: [
      s(A, 'inbox-take-over', '.pg-composer', 0, 'Reply as Wren', 'Reply'),
      s(FL, 'flock-write-update', '.pg-composer', 0, 'Writing a flock update', 'Update'),
    ],
  },
  {
    id: 'draft-card', kind: 'pattern', name: 'Ami draft', group: 'Inbox', type: 'card',
    use: 'A reply Ami drafted, waiting for approval.',
    rules: 'Shows the confidence and the source; Approve and send is the one filled button.',
    a11y: 'The confidence is in words, not color alone.',
    parts: ['card', 'button', 'chip'],
    samples: [
      s(A, 'inbox-draft', '.pg-draft', 0, 'A draft with its confidence', 'Default'),
      s(A, 'inbox-draft-phone', '.pg-draft', 0, 'Phone draft', 'Phone'),
    ],
  },
  {
    id: 'ami-status', kind: 'pattern', name: 'Ami status', group: 'App shell', type: 'notice',
    use: 'The live Ami line at the foot of the sidebar.',
    rules: 'One bold status line and one line of what it did today.',
    a11y: 'A status that updates politely.',
    props: { state: ['working', 'paused'] },
    samples: [
      s(A, 'inbox', '.pg-ami-status', 0, 'Working', 'Working', { props: { state: 'working' } }),
      s(A, 'inbox-ami-paused', '.pg-ami-status', 0, 'Paused', 'Paused', { props: { state: 'paused' } }),
    ],
  },
  {
    id: 'side-item', kind: 'pattern', name: 'Sidebar item', group: 'App shell', type: 'navigation',
    use: 'One view or pigeonhole in the sidebar.',
    rules: 'Counts in mono; the current view carries aria-current; pigeonhole items carry their marker.',
    a11y: 'aria-label "name, count open"; aria-current="page" on the open view.',
    parts: ['marker', 'stat'],
    props: { current: 'boolean', kind: ['view', 'pigeonhole'] },
    samples: [
      s(A, 'inbox', '.pg-side-item', 0, 'The current view', 'Current', { props: { current: true, kind: 'view' } }),
      s(TU, 'ami', '.pg-side-item--hole', 0, 'A pigeonhole with its marker', 'Pigeonhole', { props: { current: false, kind: 'pigeonhole' } }),
    ],
  },
  {
    id: 'side-find', kind: 'pattern', name: 'Sidebar find', group: 'App shell', type: 'search',
    use: 'Find at the top of the sidebar.',
    rules: 'A search field, never a button that opens a page.',
    a11y: 'input type="search" with aria-label="Find".',
    samples: [
      s(A, 'inbox', '.pg-side-find', 0, 'Empty find field', 'Default'),
    ],
  },
  {
    id: 'field-row', kind: 'pattern', name: 'Setting row', group: 'Settings', type: 'text-input',
    use: 'One labelled setting with its control, on Ami and settings pages.',
    rules: 'The label names the setting; the control sits right or below; a sublabel explains in one line.',
    a11y: 'The row text labels the control.',
    parts: ['field', 'switch', 'button'],
    samples: [
      s(TU, 'ami', '.ami-autonomy-row', 0, 'Autonomy pills for one pigeonhole', 'Autonomy'),
    ],
  },
  {
    id: 'person-row', kind: 'pattern', name: 'Person row', group: 'Team', type: 'list-row',
    use: 'One teammate on the team page.',
    rules: 'Initials avatar, name, role; their state in words.',
    a11y: 'Read as "name, role, state".',
    parts: ['avatar', 'chip'],
    samples: [
      s(T, 'team', '.team-member', 0, 'A teammate row', 'Default'),
    ],
  },
  {
    id: 'steps', kind: 'pattern', name: 'Steps', group: 'Flocks', type: 'notice',
    use: 'The timeline of what happened in a flock.',
    rules: 'Each step: when, then what, shortest first.',
    a11y: 'An ordered list; times are read as words.',
    samples: [
      s(FL, 'flock', '.pg-steps', 0, 'A flock\'s timeline', 'Default'),
    ],
  },
  {
    id: 'banner-pattern', kind: 'pattern', name: 'Page banner', group: 'Inbox', type: 'notice',
    use: 'The banner row at the top of a page\'s content.',
    rules: 'Full width of the content column; one action at most.',
    a11y: 'Announced as a status before the content.',
    parts: ['banner', 'button'],
    samples: [
      s(B, 'billing-card-added', '.pg-banner', 0, 'Card added, with its action', 'Default'),
    ],
  },
  {
    id: 'email-frame', kind: 'pattern', name: 'Email', group: 'Emails', type: 'card',
    use: 'The envelope and card every Pigeon email is drawn in.',
    rules: 'Envelope header states From and To; the card holds the words.',
    a11y: 'Heading first; links are real links.',
    samples: [
      s(E, 'email-sign-in', '.em-mail', 0, 'The sign-in email', 'SignIn'),
      s(E, 'email-receipt', '.em-mail', 0, 'A receipt', 'Receipt'),
    ],
  },
  {
    id: 'widget-frame', kind: 'pattern', name: 'Chat widget', group: 'Chat widget', type: 'dialog',
    use: 'The customer-facing chat window on Bird Seed.',
    rules: 'Says "A person is on the way" when a human takes over; starters are real questions.',
    a11y: 'A labelled dialog with a close button; messages read oldest first.',
    parts: ['avatar', 'button', 'field'],
    samples: [
      s(CU, 'chat-widget', '.pg-widget', 0, 'Offering help', 'Default'),
      s(CU, 'chat-widget-conversation', '.pg-widget', 0, 'In conversation', 'Conversation'),
    ],
  },
)

// ---------- LAYOUTS ----------
things.push(
  {
    id: 'app-shell', kind: 'layout', name: 'App shell', type: 'page-frame',
    use: 'The frame every signed-in page sits in: ink sidebar, resizable columns, phone bar and dock.',
    rules: 'Every signed-in screen renders inside it; a screen never draws its own sidebar, menu or header.',
    a11y: 'Skip link first, then landmarks: nav Views, nav Pigeonholes, main #main.',
    parts: ['skip-link', 'brand', 'side-find', 'side-item', 'ami-status', 'account-trigger', 'avatar'],
    samples: [
      s(A, 'inbox', '.pg-shell', 0, 'Desktop, the inbox inside the shell', 'Desktop'),
      s(A, 'inbox-phone', '.pg-shell', 0, 'Phone, with bar and dock', 'Phone'),
    ],
  },
  {
    id: 'site-frame', kind: 'layout', name: 'Site frame', type: 'page-frame',
    use: 'The public website frame: header, sections, footer.',
    rules: 'Marketing copy only; sign-in links back to the app.',
    a11y: 'A real header and footer; headings in order.',
    parts: ['brand', 'link'],
    samples: [
      s(V, 'site-home', '.site-frame', 0, 'The home page inside the site frame', 'Desktop'),
      s(V, 'site-home-phone', '.site-frame', 0, 'Phone', 'Phone'),
    ],
  },
  {
    id: 'email-page', kind: 'layout', name: 'Email page', type: 'page-frame',
    use: 'The page frame for transactional email previews.',
    rules: 'Centered card on paper; nothing interactive beyond links.',
    a11y: 'One h1, the email subject.',
    parts: ['email-frame'],
    samples: [
      s(E, 'email-sign-in', '.em-page', 0, 'The email page', 'Desktop'),
      s(E, 'email-sign-in-phone', '.em-page', 0, 'Phone', 'Phone'),
    ],
  },
  {
    id: 'widget-page', kind: 'layout', name: 'Widget page', type: 'page-frame',
    use: 'The customer-side page holding the chat widget.',
    rules: 'The widget floats over the demo site; the page exists to host it.',
    a11y: 'The widget is the labelled dialog; the page behind is inert.',
    parts: ['widget-frame'],
    samples: [
      s(CU, 'chat-widget', '.pg-widget', 0, 'Widget over the demo page', 'Desktop'),
      s(CU, 'chat-widget-phone', '.pg-widget', 0, 'Phone', 'Phone'),
    ],
  },
  {
    id: 'auth-frame', kind: 'layout', name: 'Sign-in frame', type: 'page-frame',
    use: 'The frame for sign-in, sent-link and expired-link pages, and invite acceptance.',
    rules: 'A centered brand and card on paper; nothing competes with the one action.',
    a11y: 'One h1; the form is labelled; errors announce.',
    parts: ['brand', 'field', 'button'],
    samples: [
      s(F, 'sign-in', '.sign-in', 0, 'Sign in to Pigeon', 'Desktop'),
      s(T, 'invite-accept', '.sign-in', 0, 'Accepting an invite', 'InviteForm'),
    ],
  },
  {
    id: 'onboard-frame', kind: 'layout', name: 'Onboarding frame', type: 'page-frame',
    use: 'The wizard frame for first-run onboarding: rail with steps, step content.',
    rules: 'The rail shows where you are; one question per step.',
    a11y: 'Steps are a labelled list; the current step is aria-current.',
    parts: ['brand', 'field', 'button'],
    samples: [
      s(F, 'onboarding-address', '.ob-wizard', 0, 'The wizard around a step', 'Wizard'),
    ],
  },
)

// ---------- SCREENS (generated from states.json) ----------
const groupOf = (id, file) => {
  if (/^site-/.test(id)) return 'Site'
  if (/^(email-|slack-reply$|return-flight-email$)/.test(id)) return 'Emails'
  if (/^(chat-widget|customer-help)/.test(id)) return 'Chat widget'
  if (/^(sign-in|onboarding|invite-)/.test(id)) return 'First run'
  if (/^(billing)/.test(id)) return 'Billing'
  if (/^(connectors|connector-)/.test(id)) return 'Connectors'
  if (/^(flock|flocks|feedback|return-flight)/.test(id)) return 'Flocks'
  if (/^(handoff)/.test(id)) return 'Handoff'
  if (/^(team)/.test(id)) return 'Team'
  if (/^(account-menu|ami|pigeonhole|rename-workspace)/.test(id)) return 'Settings'
  if (/^(inbox|app-|find|page-menu|bottom-menu)/.test(id)) return 'Inbox'
  return file.replace('.html', '')
}

const layoutOf = (screenId, file) => {
  if (/^site-/.test(screenId)) return ['site-frame']
  if (/^(email-|slack-reply$|return-flight-email$)/.test(screenId)) return ['email-page']
  if (/^(chat-widget|customer-help)/.test(screenId)) return ['widget-page']
  if (/^(sign-in|sign-in-sent|sign-in-expired|invite-)/.test(screenId)) return ['auth-frame']
  if (/^onboarding-/.test(screenId)) return ['onboard-frame']
  if (/^inbox-after-onboarding/.test(screenId)) return ['app-shell']
  return ['app-shell']
}

// ---------- SCREENS (one per live-states nav anchor) ----------
// Every anchor in a prototype's live-states nav is its own screen (todo_0BwqaKAl,
// Dec 8 2026). A desktop anchor X gets a Desktop sample pinning X and, when the
// same file's nav offers X-phone, a Phone sample pinning it; a phone-only anchor
// gets a Phone sample only. The prototypes' data-screens attributes are page
// groupings, not screens: anchor coverage is the source of truth.
const byAnchor = new Map()
for (const st of states) {
  if (!byAnchor.has(st.state)) byAnchor.set(st.state, [])
  byAnchor.get(st.state).push(st)
}

const pascal = w => w.replace(/[^a-z0-9]+(.)?/g, (_, c) => (c || '').toUpperCase()).replace(/^./, c => c.toUpperCase())
const shortLabel = (st, fallback) => (st.label || '').replace(/^.*?:\s*/, '').slice(0, 90) || fallback

for (const anchor of [...byAnchor.keys()].sort()) {
  // A -phone twin is pinned by its desktop anchor's Phone sample, never a screen of its own.
  if (anchor.endsWith('-phone') && byAnchor.has(anchor.slice(0, -'-phone'.length))) continue
  const desktopList = byAnchor.get(anchor).filter(x => x.width !== 390)
  // A phone-only anchor's own entries are its Phone samples; a desktop anchor's
  // Phone samples come from its -phone twin's entries.
  const phoneList = desktopList.length ? (byAnchor.get(anchor + '-phone') ?? []) : byAnchor.get(anchor)
  const first = desktopList[0] ?? phoneList[0]
  const group = groupOf(anchor, first.file)
  const layout = layoutOf(anchor, first.file)
  const samples = []
  const filesWith = [...new Set([...desktopList, ...phoneList].map(x => x.file))]
  for (const [fi, file] of filesWith.entries()) {
    const desktop = desktopList.find(x => x.file === file)
    const phone = phoneList.find(x => x.file === file)
    const add = (st, story) => samples.push(s(st.file, st.state, ':scope', 0, shortLabel(st, story), story))
    // The first file names its exports Desktop/Phone; a second file drawing the
    // same anchor (e.g. return-flight-email in emails and flock) names them after itself.
    if (fi === 0) {
      if (desktop) add(desktop, 'Desktop')
      if (phone) add(phone, 'Phone')
    } else {
      if (desktop) add(desktop, pascal(file.replace('.html', '')))
      if (phone) add(phone, pascal(file.replace('.html', '')) + 'Phone')
    }
  }
  things.push({
    id: `screen-${anchor}`, kind: 'screen', name: anchor, group,
    ...(layout.length ? { parts: layout } : {}),
    samples,
  })
}

const out = {
  title: 'Pigeon design system',
  root: '',
  intro: 'Pigeon: the shared inbox for software teams. Every thing here is cut live from the eleven prototypes in design/prototypes/. Calm, warm, precise: ink on warm paper, violet for Ami, green for done. No shadows, no gradients, no dark theme, no icon-library icons.',
  notInScope: ['Native mobile apps: the prototypes cover desktop and a 390 px phone web width only.', 'Loading states: no prototype draws one; flagged, not invented.', 'Dark mode: Q-1 rules it out; the dark values serve on-ink surfaces only.'],
  excluded: [
    'pg-col-sep: the column resize handle is part of the app shell, not a standalone component',
    'pg-row-top: part of the conversation row',
    'pg-row-subject: part of the conversation row',
    'pg-row-snip: part of the conversation row',
    'pg-row-time: part of the conversation row (mono text style)',
    'pg-side-count: the mono count inside a sidebar item',
    'pg-menu-item: a menu item inside the Menu component',
    'pg-sheet-close: the close button inside the Sheet',
    'pg-wordmark: the wordmark inside the Brand',
    'pg-marker-on-ink: the on-ink marker color pair, a token context',
  ],
  patterns: things,
}

fs.writeFileSync(path.join(HERE, 'patterns.json'), JSON.stringify(out, null, 2))
console.log('wrote patterns.json with', things.length, 'things:',
  things.filter(t => t.kind === 'component').length, 'components,',
  things.filter(t => t.kind === 'pattern').length, 'patterns,',
  things.filter(t => t.kind === 'layout').length, 'layouts,',
  things.filter(t => t.kind === 'screen').length, 'screens')
