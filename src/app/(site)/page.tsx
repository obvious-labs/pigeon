import { headers } from 'next/headers';
import { redirect } from 'next/navigation';

import { hasSessionHeaders } from '@/auth/session';
import { deployButtonUrl } from '@/core/shared/deploy-button';
import { getEnv, selfHostedLanding } from '@/env';
import { buttonClass } from '@design/components/Button';
import { chipClass } from '@design/components/Chip';
import { PigeonMark } from '@design/components/Brand';
import { AutonomyDemo } from './_components/AutonomyDemo';
import { SiteAnnouncement } from './_components/SiteAnnouncement';
import { SiteFooter } from './_components/SiteFooter';
import { SiteHeader } from './_components/SiteHeader';
import { GITHUB_URL, DOCS_URL, SELF_HOSTING_URL, repoIsPublic } from './links';

/**
 * The home page, drawn from visit.html's site-home state, word for word,
 * except where the open-source launch changes it (P-1, P-7): the eyebrow,
 * the hero's "Self-host it", the Open source section in place of the team,
 * and the two plans, Hosted and Self-hosted, both free.
 * Everything here is static markup: no database, no provider, so the page
 * loads in full even when the app and its services are down (P-2). The only
 * per-request read is the session cookie's presence (never the database),
 * which swaps every account action to "Open Pigeon" signed in (P-3).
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
    title: 'It’s pigeonholed',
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
    body: 'When the fix ships, everyone who asked hears about it. You don’t lift a wing.',
  },
] as const;

const FLOCK_STRIPS = [
  'Maria: "Export button does nothing??"',
  'Tobias: "CSV download broken on my Mac"',
  'Aiko: "Can’t export since yesterday"',
] as const;

const BULLETS = [
  'Answer the whole flock with one reply.',
  'Rank your roadmap by real people, not loud ones.',
  'Link a flock to an issue and forget about it.',
] as const;

const AMI_PILLS = ['Stripe', 'Linear', 'GitHub', 'Slack', 'Notion', 'Sentry', 'Gmail'] as const;

const OPEN_SOURCE_POINTS = [
  {
    title: 'Read the code that reads your mail',
    line: 'Every line that sorts, drafts and sends is public. See exactly what Ami can do, and what it never will.',
  },
  {
    title: 'Your key, your model',
    line: 'Bring your own AI key and Ami’s work is unlimited. Your messages go to the provider you chose, under your agreement with them.',
  },
  {
    title: 'Your Vercel, if you like',
    line: 'Deploy Pigeon to your own Vercel account, free forever, or let us run it for you. Same code either way.',
  },
] as const;

/** The pigeon mark on its own ink chip, as the chat widget tile draws it. */
function ChatWidgetMark() {
  return (
    <span className="pg-tile-icon pg-tile-icon--own">
      <PigeonMark onInk />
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

export default async function HomePage() {
  // The self-hosted landing gate (DB-5, D-06): a fork serves production
  // without SITE_WIDGET_KEY, and its / is the sign-in, not the hosted
  // marketing page. Hosted sets the key, so this never fires there — and
  // the same getEnv() read keeps the layout's widget line consistent with
  // the redirect: one lever, two behaviors.
  if (selfHostedLanding(getEnv())) {
    redirect('/sign-in');
  }
  const signedIn = hasSessionHeaders(await headers());
  const startHref = '/sign-in?intent=start';
  const openPigeon = signedIn;

  return (
    <>
      <SiteAnnouncement />
      <SiteHeader variant="home" signedIn={signedIn} />
      <main>
        <section className="site-hero" id="top">
          <div className="site-frame site-hero-inner">
            <div className="site-hero-copy">
              <p className="site-eyebrow">The open-source shared inbox for software teams</p>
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
                <a className={buttonClass('secondary', 'lg')} href={SELF_HOSTING_URL}>
                  Self-host it
                </a>
              </div>
              <p className="site-note">
                Free and open source. 100 conversations a month with Ami on us, unlimited with your
                own AI key. No card.
              </p>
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
                From &quot;it&rsquo;s broken&quot; to &quot;it&rsquo;s fixed&quot;, in four flaps.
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
                Your team sees the problem and how many people it&rsquo;s hurting, with the issue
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
            <AutonomyDemo />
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
                <strong>Coming next:</strong> Jira, PagerDuty, HubSpot, and Zendesk import. Or build
                your own: connectors are open source.
              </p>
              {repoIsPublic() && (
                <a
                  className="pg-link"
                  href={`${GITHUB_URL}/blob/main/docs/guides/adding-a-connector.md`}
                >
                  Build a connector
                </a>
              )}
            </div>
          </div>
        </section>
        <section className="site-section site-section--flush-top site-return-flight">
          <div className="site-frame site-return-panel">
            <div className="site-return-copy">
              <p className="site-eyebrow site-eyebrow--panel">Return flight</p>
              <h2 className="site-h2 site-h2--panel">
                &quot;We&rsquo;ll let you know when it&rsquo;s fixed.&quot; And then you do.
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
        <section className="site-section site-open" id="open-source">
          <div className="site-frame site-stack">
            <div className="site-head site-head--wide">
              <p className="site-eyebrow">Open source</p>
              <h2 className="site-h2">Out in the open. No secrets in the coop.</h2>
              <p className="site-sub site-sub--wide">
                Pigeon handles your customers&rsquo; messages, so you should be able to read every
                line of it. The whole product is open source, built in public, and yours to run.
              </p>
            </div>
            <div className="site-open-cards">
              {OPEN_SOURCE_POINTS.map((point) => (
                <div className="site-open-card" key={point.title}>
                  <h3 className="site-h3 site-h3--name">{point.title}</h3>
                  <p className="site-open-line">{point.line}</p>
                </div>
              ))}
            </div>
            <div className="site-btn-row">
              {repoIsPublic() && (
                <a className={buttonClass('primary', 'lg')} href={deployButtonUrl()}>
                  Deploy with Vercel
                </a>
              )}
              {repoIsPublic() && (
                <a className={buttonClass('secondary', 'lg')} href={GITHUB_URL}>
                  View on GitHub
                </a>
              )}
              <a className={buttonClass('secondary', 'lg')} href={DOCS_URL}>
                Read the docs
              </a>
            </div>
            {repoIsPublic() && (
              <div className="site-open-deploy">
                <p className="site-open-line">
                  Deploy does the setup for you: it clones Pigeon into your GitHub account, creates
                  a Neon Postgres database, and runs the migrations. A few minutes later your own
                  Pigeon is live on your own Vercel account.
                </p>
                <p className="site-open-line">
                  It runs on Vercel&rsquo;s Hobby plan: the frequent work happens when a message
                  arrives, and one daily catch-up cron keeps everything current. No Pro plan
                  required.
                </p>
              </div>
            )}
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
                  <h3 className="site-h3">Hosted</h3>
                </div>
                <p className="site-pricing-price">
                  <span>$0</span>
                </p>
                <p className="site-pricing-promise">We run it. You answer customers.</p>
                <ul className="site-pricing-lines">
                  <li>100 conversations a month with Ami, on us</li>
                  <li>Unlimited with your own AI key</li>
                  <li>Unlimited seats</li>
                  <li>Flocks, Return flight and all six connectors</li>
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
                  <h3 className="site-h3">Self-hosted</h3>
                  <span className="site-pricing-badge">Open source</span>
                </div>
                <p className="site-pricing-price">
                  <span>$0</span>
                  <span className="site-pricing-unit"> forever</span>
                </p>
                <p className="site-pricing-promise">Your Vercel, your data, your model.</p>
                <ul className="site-pricing-lines">
                  <li>Everything in Hosted, with no limits</li>
                  <li>One-click deploy to your Vercel account</li>
                  <li>Your own AI key</li>
                  <li>Read and change every line</li>
                </ul>
                <a
                  className="pg-btn pg-btn--light pg-btn--md site-pricing-button"
                  href={SELF_HOSTING_URL}
                >
                  Read the self-hosting guide
                </a>
              </div>
            </div>
            <p className="site-pricing-note">
              With your own AI key, your model provider bills you directly for Ami&rsquo;s work. We
              never mark it up.
            </p>
          </div>
        </section>
      </main>
      <SiteFooter signedIn={signedIn} variant="home" />
    </>
  );
}
