import { Avatar } from '../../../design/system/components/Avatar';
import { buttonClass } from '../../../design/system/components/Button';
import { chipClass } from '../../../design/system/components/Chip';
import { isSignedIn } from './_components/session';
import { SiteFooter } from './_components/SiteFooter';
import { SiteHeader } from './_components/SiteHeader';

/**
 * The home page, drawn from visit.html's site-home state, word for word.
 * Everything here is static markup: no database, no session, no provider, so
 * the page loads in full even when the app and its services are down (P-2).
 * Signed in, every account action reads "Open Pigeon" (P-3).
 *
 * Buttons that are links compose the design library's buttonClass; the card,
 * chip and tile markup mirrors the prototype's classes exactly (the library's
 * Card and Chip render <div>/<span> without the site modifiers yet; see
 * docs/BUILD-NOTES.md).
 */

const WALL_BOXES = [
  {
    name: 'Bug',
    count: 12,
    items: [
      { tone: 'violet', text: 'Export fails on Safari' },
      { tone: 'violet', text: 'Login loop on mobile' },
    ],
  },
  {
    name: 'Billing',
    count: 7,
    items: [
      { tone: 'green', text: 'Charged twice' },
      { tone: 'green', text: 'Need an invoice' },
    ],
  },
  {
    name: 'How-to',
    count: 23,
    items: [
      { tone: 'orange', text: 'Invite a teammate?' },
      { tone: 'orange', text: 'Change my email' },
      { tone: 'orange', text: 'Where are exports?' },
    ],
  },
  { name: 'Requests', count: 9, items: [{ tone: 'line', text: 'Dark mode, please' }] },
  { name: 'Urgent', count: 2, items: [{ tone: 'ink', text: 'Whole team locked out' }] },
  { name: 'Needs a human', count: 3, items: [{ tone: 'violet', text: 'Contract question' }] },
  { name: 'Kind words', count: 5, items: [{ tone: 'green', text: 'You saved my launch' }] },
] as const;

const HOW_STEPS = [
  {
    number: '01',
    title: 'It lands',
    body: 'Email, chat, and Slack all arrive in one inbox your whole team shares.',
  },
  {
    number: '02',
    title: "It's pigeonholed",
    body: 'Every message is sorted on arrival. Nobody files anything by hand, ever again.',
  },
  {
    number: '03',
    title: 'Ami answers',
    body: 'Ami drafts a reply from your docs and past threads, and checks Stripe, Sentry, and Notion for the facts.',
  },
  {
    number: '04',
    title: 'Return flight',
    body: "When the fix ships, everyone who asked hears about it. You don't lift a wing.",
  },
] as const;

const FLOCK_STRIPS = [
  'Maria: "Export button does nothing??"',
  'Tobias: "CSV download broken on my Mac"',
  'Aiko: "Can\'t export since yesterday"',
] as const;

const BULLETS = [
  'Answer the whole flock with one reply.',
  'Rank your roadmap by real people, not loud ones.',
  'Link a flock to an issue and forget about it.',
] as const;

const AMI_PILLS = ['Stripe', 'Linear', 'GitHub', 'Slack', 'Notion', 'Sentry', 'Gmail'] as const;

const AUTONOMY_ROWS = [
  { name: 'Bug', pressed: 'Ask first', note: 'Ami sends after one tap of approval.' },
  {
    name: 'Billing',
    pressed: 'Draft only',
    note: 'Ami writes a draft and waits for a person to send it.',
  },
  { name: 'How-to', pressed: 'Send', note: 'Ami replies on its own and logs what it did.' },
  { name: 'Feature request', pressed: 'Ask first', note: 'Ami sends after one tap of approval.' },
] as const;

const AUTONOMY_LEVELS = ['Draft only', 'Ask first', 'Send'] as const;

const TEAM = [
  {
    initials: 'IB',
    fill: '#5B3FD9',
    ink: '#FFFFFF',
    name: 'Imani Brooks',
    title: 'CEO, co-founder',
    line: 'Answered 40,000 support emails by hand. Her grandfather raced pigeons in Baltimore.',
  },
  {
    initials: 'RM',
    fill: '#15171C',
    ink: '#F2F3EF',
    name: 'Rafael Mendes',
    title: 'CTO, co-founder',
    line: 'A decade of email delivery infrastructure. Reads every change before it ships. Hates pagers.',
  },
  {
    initials: 'PR',
    fill: '#F28C28',
    ink: '#15171C',
    name: 'Priya Raman',
    title: 'Founding engineer',
    line: 'Former search engineer who wrote the sorting model. Believes everything deserves a shortcut.',
  },
  {
    initials: 'JL',
    fill: '#0B7A66',
    ink: '#FFFFFF',
    name: 'Jonas Lindqvist',
    title: 'Founding designer',
    line: 'Used to design transit maps. Drew Ami in an afternoon and has refined the beak ever since.',
  },
  {
    initials: 'DA',
    fill: '#C9CFD9',
    ink: '#15171C',
    name: 'Dee Alvarez',
    title: 'Head of customers',
    line: "Former 911 dispatcher. Runs Pigeon's own support on Pigeon, so the bugs find her first.",
  },
] as const;

/** The pigeon mark on its own ink chip, as the chat widget tile draws it. */
function ChatWidgetMark() {
  return (
    <span className="pg-tile-icon pg-tile-icon--own">
      <svg
        aria-hidden="true"
        viewBox="0 0 40 40"
        width="28"
        height="28"
        xmlns="http://www.w3.org/2000/svg"
      >
        <circle cx="18" cy="20" r="14" fill="var(--ground)" />
        <path d="M30 16 L39 20 L30 24 Z" fill="var(--ground)" />
        <circle cx="21" cy="17" r="4.5" fill="var(--orange)" />
        <circle cx="21" cy="17" r="2" fill="var(--ink)" />
      </svg>
    </span>
  );
}

function Tile({
  icon,
  alt,
  name,
  line,
}: {
  icon?: string;
  alt?: string;
  name: string;
  line: string;
}) {
  return (
    <div className="pg-tile">
      {icon === undefined ? (
        <ChatWidgetMark />
      ) : (
        <img alt={alt ?? ''} className="pg-tile-icon" height="44" src={icon} width="44" />
      )}
      <div>
        <span className="pg-tile-name">{name}</span>
        <span className="pg-tile-line">{line}</span>
      </div>
    </div>
  );
}

export default function HomePage() {
  const signedIn = isSignedIn();
  const startHref = '/sign-in?intent=start';
  const openPigeon = signedIn;

  return (
    <>
      <SiteHeader variant="home" signedIn={signedIn} />
      <main>
        <section className="site-hero" id="top">
          <div className="site-frame site-hero-inner">
            <div className="site-hero-copy">
              <p className="site-eyebrow">The shared inbox for software teams</p>
              <h1 className="site-h1">
                Every message finds its way <span className="site-h1-home">home.</span>
              </h1>
              <p className="site-lead">
                Pigeon sorts every customer message into the right pigeonhole, drafts the answer,
                and tells people the moment their fix ships. Your support@ address stops being a
                rooftop full of birds.
              </p>
              <div className="site-btn-row">
                {openPigeon ? (
                  <a className={buttonClass('primary', 'lg')} href="/inbox/all">
                    Open Pigeon
                  </a>
                ) : (
                  <a className={buttonClass('primary', 'lg')} href={startHref}>
                    Start free
                  </a>
                )}
                <a className={buttonClass('secondary', 'lg')} href="#ami">
                  See Ami at work
                </a>
              </div>
              <p className="site-note">Free for your first 100 conversations a month. No card.</p>
            </div>
            <div className="site-collage">
              <div aria-hidden="true" className="site-landed">
                <span className="site-landed-label">Just landed</span>
                <span className="site-landed-quote">
                  &quot;I was charged twice this month&quot;
                </span>
                <span className="site-landed-line">Sorted to Billing. Ami is drafting.</span>
              </div>
              <img
                alt="Ami, the Pigeon mascot, perched on the pigeonholes"
                className="site-ami-picture"
                height="142"
                src="/site/ami-on-pigeonholes.svg"
                width="170"
              />
              <div aria-hidden="true" className="site-wall">
                {WALL_BOXES.map((box) => (
                  <div className="site-wall-box" key={box.name}>
                    <span className="site-wall-head">
                      <span className="site-wall-name">{box.name}</span>
                      <span className="site-wall-count">{box.count}</span>
                    </span>
                    <span className="site-wall-items">
                      {box.items.map((item) => (
                        <span className={`site-wall-item--${item.tone}`} key={item.text}>
                          {item.text}
                        </span>
                      ))}
                    </span>
                  </div>
                ))}
                <div className="site-wall-box site-wall-box--raised">
                  <span className="site-wall-head">
                    <span className="site-wall-name">Shooed</span>
                    <span className="site-wall-count">64</span>
                  </span>
                  <span className="site-wall-plain">
                    Spam and cold pitches never reach a person.
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>
        <div aria-hidden="true" className="site-band">
          <span className="site-band-word">bug</span>
          <span className="site-band-slash-violet">/</span>
          <span className="site-band-word">billing</span>
          <span className="site-band-slash-green">/</span>
          <span className="site-band-word">how-to</span>
          <span className="site-band-slash-violet">/</span>
          <span className="site-band-word">feature request</span>
          <span className="site-band-slash-green">/</span>
          <span className="site-band-word">urgent</span>
          <span className="site-band-slash-violet">/</span>
          <span className="site-band-word">needs a human</span>
          <span className="site-band-slash-green">/</span>
          <span className="site-band-word">kind words</span>
          <span className="site-band-slash-violet">/</span>
          <span className="site-band-word">shooed</span>
        </div>
        <section className="site-section site-how" id="how">
          <div className="site-frame site-stack site-stack--wide">
            <div className="site-head">
              <p className="site-eyebrow">The flight path</p>
              <h2 className="site-h2">
                From &quot;it&apos;s broken&quot; to &quot;it&apos;s fixed&quot;, in four flaps.
              </h2>
            </div>
            <div className="site-how-steps">
              {HOW_STEPS.map((step) => (
                <div className="site-how-step" key={step.number}>
                  <span className="site-how-number">{step.number}</span>
                  <h3 className="site-h3 site-h3--step">{step.title}</h3>
                  <p className="site-body">{step.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
        <section className="site-section site-flocks" id="flocks">
          <div className="site-frame site-split">
            <div className="site-col">
              <p className="site-eyebrow site-eyebrow--on-ink">Flocks</p>
              <h2 className="site-h2">
                Forty-one emails. <span className="site-h2-accent">One problem.</span>
              </h2>
              <p className="site-sub site-sub--on-ink">
                When many people write in about the same thing, Pigeon gathers them into a flock.
                Your team sees the problem and how many people it&apos;s hurting, with the issue
                already linked.
              </p>
              <ul className="site-bullets">
                {BULLETS.map((bullet) => (
                  <li key={bullet}>{bullet}</li>
                ))}
              </ul>
            </div>
            <div className="site-flocks-cards">
              <div aria-hidden="true" className="site-flocks-strips">
                {FLOCK_STRIPS.map((strip, index) => (
                  <div className={`site-flock-strip site-flock-strip--${index + 1}`} key={strip}>
                    {strip}
                  </div>
                ))}
              </div>
              <p className="site-flocks-more">and 38 more, gathered into</p>
              <div className="site-flock-card pg-on-ink">
                <div className="site-flock-card-head">
                  <span className="site-flock-label">Flock in Bug</span>
                  <span className="site-flock-count">41</span>
                </div>
                <h3 className="site-h3">Export to CSV fails on Safari</h3>
                <div className="site-chips">
                  <span className={`${chipClass('neutral')} pg-chip--outline pg-chip--site`}>
                    Linked to PGN-212
                  </span>
                  <span className={`${chipClass('neutral')} pg-chip--outline pg-chip--site`}>
                    Started Monday
                  </span>
                  <span className={`${chipClass('solid')} pg-chip--site`}>Fix in review</span>
                </div>
              </div>
            </div>
          </div>
        </section>
        <section className="site-section site-ami" id="ami">
          <div className="site-frame site-split site-split--top">
            <div className="site-col">
              <p className="site-eyebrow">Meet Ami</p>
              <h2 className="site-h2">An agent on exactly as long a leash as you like.</h2>
              <p className="site-sub">
                Ami reads your docs, your past replies, and your connected tools before writing a
                word. You decide, pigeonhole by pigeonhole, how much Ami does alone.
              </p>
              <p className="site-ami-note">
                Try the switches. This is the real settings screen, give or take a feather.
              </p>
              <div className="site-ami-pills">
                {AMI_PILLS.map((pill) => (
                  <span className="site-ami-pill" key={pill}>
                    {pill}
                  </span>
                ))}
              </div>
            </div>
            <div className="site-autonomy-card">
              <div className="site-autonomy-head">
                <span className="site-autonomy-title">Ami&apos;s autonomy</span>
                <span className="site-autonomy-where">Settings / Agent</span>
              </div>
              {AUTONOMY_ROWS.map((row) => (
                <div className="site-autonomy-row" key={row.name}>
                  <span className="site-autonomy-name">{row.name}</span>
                  <div>
                    <div aria-label={`Autonomy for ${row.name}`} className="pg-seg" role="group">
                      {AUTONOMY_LEVELS.map((level) => {
                        const pressed = level === row.pressed;
                        return (
                          <button
                            aria-pressed={pressed}
                            key={level}
                            tabIndex={pressed ? 0 : -1}
                            type="button"
                          >
                            {level}
                          </button>
                        );
                      })}
                    </div>
                    <p aria-live="polite" className="pg-t-meta">
                      {row.note}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
        <section className="site-section site-section--flush-top site-connectors" id="connectors">
          <div className="site-frame site-stack">
            <div className="site-head site-head--wide">
              <p className="site-eyebrow">Connectors</p>
              <h2 className="site-h2">Connect the tools your team already uses.</h2>
              <p className="site-sub site-sub--wide">
                Bring in messages from email and chat, give Ami the billing, docs, and error data it
                needs to answer, and send bugs to your issue tracker.
              </p>
            </div>
            <div className="site-connectors-cards">
              <div className="pg-card pg-card--site">
                <div className="site-connectors-card">
                  <h3 className="site-h3">Incoming messages</h3>
                  <div className="site-connector-row">
                    <Tile
                      alt=""
                      icon="/site/connector-gmail.jpg"
                      line="Receive and send email from your support address."
                      name="Gmail"
                    />
                  </div>
                  <div className="site-connector-row">
                    <Tile
                      alt=""
                      icon="/site/connector-slack.jpg"
                      line="Answer messages from shared customer channels."
                      name="Slack"
                    />
                  </div>
                  <div className="site-connector-row">
                    <Tile line="Add live chat to your app and help center." name="Chat widget" />
                  </div>
                </div>
              </div>
              <div className="pg-card pg-card--site">
                <div className="site-connectors-card">
                  <h3 className="site-h3">Context for replies</h3>
                  <div className="site-connector-row">
                    <Tile
                      alt=""
                      icon="/site/connector-stripe.jpg"
                      line="Look up charges, plans, and invoices, and issue refunds."
                      name="Stripe"
                    />
                  </div>
                  <div className="site-connector-row">
                    <Tile
                      alt=""
                      icon="/site/connector-notion.jpg"
                      line="Answer from your help pages and link to them."
                      name="Notion"
                    />
                  </div>
                  <div className="site-connector-row">
                    <Tile
                      alt=""
                      icon="/site/connector-sentry.jpg"
                      line="Attach the matching error to each bug report."
                      name="Sentry"
                    />
                    <span className={`${chipClass('neutral')} pg-chip--site`}>Coming soon</span>
                  </div>
                </div>
              </div>
              <div className="pg-card pg-card--ink pg-card--site pg-on-ink">
                <div className="site-connectors-card">
                  <h3 className="site-h3">Issue tracking</h3>
                  <div className="site-connector-row">
                    <Tile
                      alt=""
                      icon="/site/connector-linear.jpg"
                      line="Create an issue from a flock and track its status."
                      name="Linear"
                    />
                    <span className={`${chipClass('neutral')} pg-chip--site`}>Coming soon</span>
                  </div>
                  <div className="site-connector-row">
                    <Tile
                      alt=""
                      icon="/site/connector-github.jpg"
                      line="Notify customers when the fix is merged."
                      name="GitHub"
                    />
                  </div>
                </div>
              </div>
            </div>
            <div className="site-connectors-next">
              <p>
                <strong>Coming next:</strong> Jira, PagerDuty, HubSpot, and Zendesk import.
              </p>
              <a className="pg-link" href="/changelog">
                View the changelog
              </a>
            </div>
          </div>
        </section>
        <section className="site-section site-section--flush-top site-return-flight">
          <div className="site-frame site-return-panel">
            <div className="site-return-copy">
              <p className="site-eyebrow site-eyebrow--panel">Return flight</p>
              <h2 className="site-h2 site-h2--panel">
                &quot;We&apos;ll let you know when it&apos;s fixed.&quot; And then you do.
              </h2>
              <p className="site-sub site-sub--panel">
                The promise every support team makes and almost nobody keeps. When the linked issue
                ships, Pigeon writes back to every person in the flock.
              </p>
            </div>
            <div className="site-return-note">
              <div className="site-return-note-head">
                <span className="site-return-note-from">From Ami at Pigeon, to 41 people</span>
                <span className="site-return-note-time">Thu 9:14</span>
              </div>
              <h3 className="site-h3 site-h3--panel">The export bug you reported is fixed</h3>
              <p className="site-return-note-body">
                Hi Maria, on Monday you told us the Export button did nothing in Safari. The fix
                went live a few minutes ago. Thanks for flagging it, and sorry for the wait.
              </p>
              <div className="site-return-chips">
                <span className={`${chipClass('green')} pg-chip--site`}>PGN-212 shipped</span>
                <span className={`${chipClass('neutral')} pg-chip--site`}>Sent automatically</span>
              </div>
            </div>
          </div>
        </section>
        <section className="site-why">
          <div className="site-why-frame">
            <p className="site-eyebrow site-eyebrow--on-violet">Why a pigeon</p>
            <p className="site-why-line">
              In 1918 a carrier pigeon named Cher Ami flew one message through gunfire and saved 194
              soldiers. Nobody lost the thread. Nobody said &quot;per my last email.&quot;
            </p>
            <p className="site-why-follow">
              We named our agent after her. The standard is the same: the message gets through, to
              the one who can act on it.
            </p>
          </div>
        </section>
        <section className="site-section site-team" id="team">
          <div className="site-frame site-stack">
            <div className="site-head">
              <p className="site-eyebrow">The whole flock</p>
              <h2 className="site-h2">Five people in Brooklyn. Yes, that&apos;s everyone.</h2>
            </div>
            <div className="site-team-cards">
              {TEAM.map((person) => (
                <div className="site-team-card" key={person.name}>
                  <div aria-hidden="true">
                    <Avatar fill={person.fill} ink={person.ink} size={64}>
                      {person.initials}
                    </Avatar>
                  </div>
                  <h3 className="site-h3 site-h3--name">{person.name}</h3>
                  <p className="site-team-title">{person.title}</p>
                  <p className="site-team-line">{person.line}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
        <section className="site-section site-section--flush-top site-pricing" id="pricing">
          <div className="site-frame site-stack">
            <div className="site-head">
              <p className="site-eyebrow">Pricing</p>
              <h2 className="site-h2">Cheaper than breadcrumbs.</h2>
            </div>
            <div className="site-pricing-cards">
              <div className="pg-card pg-card--site site-pricing-card">
                <div className="site-pricing-head">
                  <h3 className="site-h3">Fledgling</h3>
                </div>
                <p className="site-pricing-price">
                  <span>$0</span>
                </p>
                <p className="site-pricing-promise">For teams finding their wings.</p>
                <ul className="site-pricing-lines">
                  <li>100 conversations a month</li>
                  <li>2 seats</li>
                  <li>Automatic pigeonholes</li>
                  <li>Ami drafts, you send</li>
                </ul>
                {openPigeon ? (
                  <a
                    className={`${buttonClass('secondary', 'md')} site-pricing-button`}
                    href="/inbox/all"
                  >
                    Open Pigeon
                  </a>
                ) : (
                  <a
                    className={`${buttonClass('secondary', 'md')} site-pricing-button`}
                    href={startHref}
                  >
                    Start free
                  </a>
                )}
              </div>
              <div className="pg-card pg-card--site site-pricing-card pg-on-ink site-pricing-card--ink">
                <div className="site-pricing-head">
                  <h3 className="site-h3">Flock</h3>
                  <span className="site-pricing-badge">Most teams</span>
                </div>
                <p className="site-pricing-price">
                  <span>$29</span>
                  <span className="site-pricing-unit"> per seat, monthly</span>
                </p>
                <p className="site-pricing-promise">Everything a growing support team needs.</p>
                <ul className="site-pricing-lines">
                  <li>Unlimited conversations</li>
                  <li>Flocks and Return flight</li>
                  <li>Ami with approval or on its own</li>
                  <li>All six connectors, more coming</li>
                </ul>
                {openPigeon ? (
                  <a
                    className="pg-btn pg-btn--light pg-btn--md site-pricing-button"
                    href="/inbox/all"
                  >
                    Open Pigeon
                  </a>
                ) : (
                  <a
                    className="pg-btn pg-btn--light pg-btn--md site-pricing-button"
                    href={startHref}
                  >
                    Try Flock free for 14 days
                  </a>
                )}
              </div>
              <div className="pg-card pg-card--site site-pricing-card">
                <div className="site-pricing-head">
                  <h3 className="site-h3">Airforce</h3>
                </div>
                <p className="site-pricing-price">
                  <span>Let&apos;s talk</span>
                </p>
                <p className="site-pricing-promise">For companies with rules about birds.</p>
                <ul className="site-pricing-lines">
                  <li>Single sign-on</li>
                  <li>Data residency</li>
                  <li>Autonomy policies and audit log</li>
                  <li>A named human (Dee)</li>
                </ul>
                {openPigeon ? (
                  <a
                    className={`${buttonClass('secondary', 'md')} site-pricing-button`}
                    href="/inbox/all"
                  >
                    Open Pigeon
                  </a>
                ) : (
                  <a
                    className={`${buttonClass('secondary', 'md')} site-pricing-button`}
                    href="#top"
                  >
                    Send us a message
                  </a>
                )}
              </div>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter signedIn={signedIn} variant="home" />
    </>
  );
}
