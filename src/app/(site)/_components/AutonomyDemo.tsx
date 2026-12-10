'use client';

import { useState, type ReactNode } from 'react';
import { Chip, type ChipTone } from '@design/components/Chip';

/**
 * The "Try the switches" autonomy demo. Marketing-page demo state only: each
 * switch selects its pigeonhole's level, and the panel below shows what
 * that level does to the next message in that pigeonhole, step by step, and
 * Ami's log beside it gains the matching entry at the top. The tool chips
 * drive the same panel: each shows the message it helps answer and what Ami
 * found there.
 * No product code, nothing persisted.
 */

const AUTONOMY_LEVELS = ['Draft only', 'Ask first', 'Send'] as const;

type AutonomyLevel = (typeof AUTONOMY_LEVELS)[number];

/** One sample conversation per pigeonhole, for the "what happens" panel. */
const AUTONOMY_ROWS = [
  {
    name: 'Bug',
    pressed: 'Ask first',
    from: 'Liv Sandvik',
    message: 'Export just spins forever on my MacBook.',
    reply:
      'Hi Liv, sorry about that. Export is failing in Safari and a fix is in review. It works in Chrome for now, and I’ll write again when the fix ships.',
  },
  {
    name: 'Billing',
    pressed: 'Draft only',
    from: 'Nell Abara',
    message: 'Bird Seed charged us twice on November 3rd.',
    reply:
      'Hi Nell, you’re right, and I’m sorry. A payment retry charged your card twice. I’ve refunded the duplicate $58.00.',
  },
  {
    name: 'How-to',
    pressed: 'Send',
    from: 'Yusuf Rahal',
    message: 'How do I invite a teammate?',
    reply:
      'Hi Yusuf, open Settings, then Team, and choose Invite. They get an email with a link to join.',
  },
  {
    name: 'Feature request',
    pressed: 'Ask first',
    from: 'Camille Duret',
    message: 'Dark mode, please.',
    reply:
      'Hi Camille, thanks for asking. Eight other teams want this too, so I’ve added your vote and you’ll hear from us if it ships.',
  },
] as const;

type AutonomyRowName = (typeof AUTONOMY_ROWS)[number]['name'];

/** What each level means for the reply: who sends it, and what a person does. */
const LEVEL_OUTCOME: Record<
  AutonomyLevel,
  { note: string; who: string; status: string; action: string | null; tone: 'wait' | 'sent' }
> = {
  'Draft only': {
    note: 'Ami writes a draft and waits for a person to send it.',
    who: 'A person sends',
    status: 'Ami’s draft waits in the inbox. A person reads it, edits it, and sends it.',
    action: 'Edit and send',
    tone: 'wait',
  },
  'Ask first': {
    note: 'Ami sends after one tap of approval.',
    who: 'A person approves',
    status: 'Ami’s draft waits for one tap. Approve it and Ami sends it as written.',
    action: 'Approve and send',
    tone: 'wait',
  },
  Send: {
    note: 'Ami replies on its own and logs what it did.',
    who: 'Ami sends',
    status: 'Sent by Ami in about two minutes. The step is in the log, with Undo.',
    action: null,
    tone: 'sent',
  },
};

/** What Ami's log records for the next message at each level. */
const LEVEL_LOG: Record<AutonomyLevel, { verb: string; chip: string; tone: ChipTone }> = {
  'Draft only': { verb: 'Drafted a reply for', chip: 'Waiting for a person', tone: 'violet' },
  'Ask first': { verb: 'Drafted a reply for', chip: 'Waiting for approval', tone: 'violet' },
  Send: { verb: 'Answered', chip: 'Sent alone', tone: 'green' },
};

/** The morning's log, as the Ami page shows it (tune.html, state "ami"). */
const MORNING_LOG: readonly {
  time: string;
  what: string;
  why: string;
  chip: string;
  tone: ChipTone;
}[] = [
  {
    time: '10:38 AM',
    what: 'Answered “How do I invite a teammate?”',
    why: 'Used the Notion page on seats and invites.',
    chip: 'Sent alone',
    tone: 'green',
  },
  {
    time: '10:21 AM',
    what: 'Matched a new export complaint to #212',
    why: 'Same Safari export failure as 40 earlier messages.',
    chip: 'Added to a flock',
    tone: 'neutral',
  },
  {
    time: '10:05 AM',
    what: 'Passed a contract question to a person',
    why: 'House rule: legal topics go to a human.',
    chip: 'Handed to Wren',
    tone: 'solid',
  },
  {
    time: '9:47 AM',
    what: 'Drafted a plan change for Hana Morikawa',
    why: 'Monthly to annual, with the prorated amount.',
    chip: 'Waiting for approval',
    tone: 'violet',
  },
  {
    time: '9:12 AM',
    what: 'Shooed 11 cold sales pitches',
    why: 'None of them reached the inbox.',
    chip: 'Sent alone',
    tone: 'green',
  },
];

/**
 * The tools Ami reads before it writes. Each belongs to the sample message
 * it helps answer: pressing one shows that message, with what Ami found
 * there as step 2 of the panel.
 */
const AMI_TOOLS: readonly { name: string; row: AutonomyRowName; found: string; soon?: true }[] = [
  {
    name: 'Stripe',
    row: 'Billing',
    found:
      'Two charges of $58.00 on Nov 3. The second is a retry of a payment that had already gone through.',
  },
  {
    name: 'Notion',
    row: 'How-to',
    found: 'Your “Seats and invites” help page: Settings, then Team, then Invite.',
  },
  {
    name: 'GitHub',
    row: 'Bug',
    found:
      'Issue #212, export fails in Safari. A fix is in review, and 40 other people reported it.',
  },
  {
    name: 'Slack',
    row: 'Feature request',
    found:
      'Camille wrote in your shared channel. Ami answers in the same thread, and pings your team if a person is needed.',
  },
  {
    name: 'Gmail',
    row: 'Billing',
    found: 'Nell wrote to your support address. The reply goes out from it, in the same thread.',
  },
  {
    name: 'Linear',
    row: 'Feature request',
    found:
      'The dark mode flock becomes a Linear issue, and the status of the issue drives the flock.',
    soon: true,
  },
  {
    name: 'Sentry',
    row: 'Bug',
    found:
      'The export error spike is matched to this flock, so the report arrives with its stack trace.',
    soon: true,
  },
];

/** The tool each pigeonhole's sample message leans on first. */
const ROW_TOOL: Record<AutonomyRowName, string> = {
  Bug: 'GitHub',
  Billing: 'Stripe',
  'How-to': 'Notion',
  'Feature request': 'Slack',
};

const INITIAL_PRESSED = Object.fromEntries(
  AUTONOMY_ROWS.map((row) => [row.name, row.pressed]),
) as Record<AutonomyRowName, AutonomyLevel>;

export function AutonomyDemo({ intro }: { intro: ReactNode }) {
  const [pressed, setPressed] = useState(INITIAL_PRESSED);
  const [activeName, setActiveName] = useState<AutonomyRowName>('Billing');
  const [toolName, setToolName] = useState('Stripe');
  const tool = AMI_TOOLS.find((entry) => entry.name === toolName) ?? AMI_TOOLS[0]!;
  const active = AUTONOMY_ROWS.find((row) => row.name === activeName) ?? AUTONOMY_ROWS[0];
  const level = pressed[active.name];
  const outcome = LEVEL_OUTCOME[level];
  const logged = LEVEL_LOG[level];

  return (
    <>
      <div className="site-frame site-split site-split--top">
        <div className="site-col">
          {intro}
          <div aria-label="What Ami checks" className="site-ami-pills" role="group">
            {AMI_TOOLS.map((entry) => (
              <button
                aria-pressed={entry.name === tool.name}
                className="site-ami-pill"
                key={entry.name}
                onClick={() => {
                  setToolName(entry.name);
                  setActiveName(entry.row);
                }}
                type="button"
              >
                {entry.name}
              </button>
            ))}
          </div>
        </div>
        <div className="site-autonomy-card">
          <div className="site-autonomy-head">
            <span className="site-autonomy-title">Ami&rsquo;s autonomy</span>
            <span className="site-autonomy-where">Settings / Agent</span>
          </div>
          {AUTONOMY_ROWS.map((row) => {
            const selected = pressed[row.name];
            return (
              <div
                className="site-autonomy-row"
                data-active={row.name === active.name ? 'true' : undefined}
                key={row.name}
              >
                <span className="site-autonomy-name">{row.name}</span>
                <div>
                  <div aria-label={`Autonomy for ${row.name}`} className="pg-seg" role="group">
                    {AUTONOMY_LEVELS.map((option) => {
                      const isPressed = option === selected;
                      return (
                        <button
                          aria-pressed={isPressed}
                          key={option}
                          onClick={() => {
                            setPressed({ ...pressed, [row.name]: option });
                            setActiveName(row.name);
                            if (tool.row !== row.name) setToolName(ROW_TOOL[row.name]);
                          }}
                          tabIndex={isPressed ? 0 : -1}
                          type="button"
                        >
                          {option}
                        </button>
                      );
                    })}
                  </div>
                  <p className="pg-t-meta">{LEVEL_OUTCOME[selected].note}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <div className="site-frame site-ami-result">
        <section
          aria-label="What happens to the next message"
          aria-live="polite"
          className="site-ami-next"
        >
          <div className="site-ami-card-head">
            <h3>What happens to the next {active.name} message</h3>
            <span>
              {active.name} is set to {level}
            </span>
          </div>
          <ol className="site-ami-steps">
            <li>
              <span className="site-ami-step-label">1. It lands</span>
              <div className="site-ami-bubble">
                <b>{active.from}</b>
                <span>{active.message}</span>
              </div>
            </li>
            <li>
              <span className="site-ami-step-label">
                2. Ami checks {tool.name}
                {tool.soon ? <span className="pg-tile-soon">Coming soon</span> : null}
              </span>
              <div className="site-ami-found">
                <b>{tool.name}</b>
                <span>{tool.found}</span>
              </div>
            </li>
            <li>
              <span className="site-ami-step-label">3. Ami writes the reply</span>
              <div className="site-ami-bubble site-ami-bubble--ami">
                <b>Ami</b>
                <span>{active.reply}</span>
              </div>
            </li>
            <li>
              <span className="site-ami-step-label">4. {outcome.who}</span>
              <div className="site-ami-outcome" data-tone={outcome.tone}>
                <span>{outcome.status}</span>
                {outcome.action ? (
                  <span className="site-ami-outcome-action">{outcome.action}</span>
                ) : (
                  <span className="site-ami-outcome-sent">Sent alone</span>
                )}
              </div>
            </li>
          </ol>
        </section>
        <section aria-label="What Ami did this morning" className="site-ami-log">
          <div className="site-ami-card-head">
            <h3>What Ami did this morning</h3>
            <span>Every step is logged</span>
          </div>
          <ol aria-live="polite">
            <li data-new="true" key={`${active.name}-${level}-${tool.name}`}>
              <span className="site-ami-log-time">Just now</span>
              <span className="site-ami-log-what">
                <b>
                  {logged.verb} {active.from}
                </b>
                <span>
                  Checked {tool.name}. {active.name} is set to {level}.
                </span>
              </span>
              <Chip tone={logged.tone}>{logged.chip}</Chip>
            </li>
            {MORNING_LOG.map((entry) => (
              <li key={entry.time}>
                <span className="site-ami-log-time">{entry.time}</span>
                <span className="site-ami-log-what">
                  <b>{entry.what}</b>
                  <span>{entry.why}</span>
                </span>
                <Chip tone={entry.tone}>{entry.chip}</Chip>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </>
  );
}
