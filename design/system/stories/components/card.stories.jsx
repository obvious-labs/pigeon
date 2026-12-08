import { Card } from '../../components/Card';
import { Button } from '../../components/Button';
import { Chip } from '../../components/Chip';

export default {
  title: 'Components/Card',
  tags: ['autodocs'],
  component: Card,
  argTypes: {
    surface: {
      control: 'inline-radio',
      options: ['default', 'strong', 'wash', 'message', 'on-ink', 'evidence'],
    },
  },
};

/* Autonomy rows, as the tune prototype draws them inside the strong card. */
function AutonomyRow({ label, pressed }) {
  const rows = {
    borderTop: '1px solid var(--line-soft)',
    padding: '10px 0',
    display: 'flex',
    flexWrap: 'wrap',
    gap: '8px',
  };
  return (
    <div style={rows}>
      <span style={{ fontWeight: 500 }}>{label}</span>
      <fieldset
        aria-label={`Autonomy for ${label}`}
        style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', border: 'none', margin: 0, padding: 0, minWidth: 0 }}
      >
        <Button size="sm" tone="secondary" pressed={pressed === 'Draft'}>Draft</Button>
        <Button size="sm" tone="secondary" pressed={pressed === 'Ask first'}>Ask first</Button>
        <Button size="sm" tone="secondary" pressed={pressed === 'Send'}>Send</Button>
      </fieldset>
    </div>
  );
}

const headStyle = { fontSize: '16px', fontWeight: 600 };

export const Strong = {
  name: 'Strong, emphasized border',
  render: () => (
    <Card surface="strong" style={{ maxWidth: '560px' }}>
      <h2 style={headStyle}>Autonomy, by pigeonhole</h2>
      <AutonomyRow label="Bug" pressed="Ask first" />
      <AutonomyRow label="Billing" pressed="Ask first" />
      <AutonomyRow label="How-to" pressed="Send" />
      <AutonomyRow label="Feature request" pressed="Send" />
      <AutonomyRow label="Urgent" pressed="Draft" />
    </Card>
  ),
};

export const Wash = {
  name: 'Wash, the violet-tint rules card',
  render: () => (
    <Card surface="wash" style={{ background: 'var(--violet-tint)', gap: '12px', maxWidth: '560px' }}>
      <h2 style={headStyle}>House rules</h2>
      <ul style={{ margin: 0, padding: '0 0 0 18px', display: 'flex', flexDirection: 'column', gap: '6px', lineHeight: 1.45, overflowWrap: 'anywhere' }}>
        <li style={{ overflowWrap: 'anywhere' }}>
          Never promise a date for a fix.
          <Button size="sm" tone="quiet" style={{ marginLeft: '8px' }} aria-label="Remove rule: Never promise a date for a fix.">
            Remove
          </Button>
        </li>
        <li style={{ overflowWrap: 'anywhere' }}>
          Anything legal or about contracts goes to a human.
          <Button size="sm" tone="quiet" style={{ marginLeft: '8px' }} aria-label="Remove rule: Anything legal or about contracts goes to a human.">
            Remove
          </Button>
        </li>
        <li style={{ overflowWrap: 'anywhere' }}>
          If someone is upset twice, hand over and say so.
          <Button size="sm" tone="quiet" style={{ marginLeft: '8px' }} aria-label="Remove rule: If someone is upset twice, hand over and say so.">
            Remove
          </Button>
        </li>
      </ul>
      <div style={{ alignSelf: 'flex-start' }}>
        <Button size="sm" tone="secondary">Add a rule in plain words</Button>
      </div>
    </Card>
  ),
};

export const Message = {
  name: 'Message, a customer message on a row',
  render: () => (
    <Card surface="message" style={{ maxWidth: '560px' }}>
      <div style={{ justifyContent: 'space-between', gap: 'var(--space-3)', fontSize: '14px', fontWeight: 600, display: 'flex' }}>
        <span>Oskar Oyelowo</span>
        <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-meta)', fontSize: '12px', fontWeight: 400 }}>10:36 AM via Gmail</span>
      </div>
      <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', margin: 0 }}>
        Hi, how do I invite a teammate to our workspace?
      </p>
    </Card>
  ),
};

export const OnInk = {
  name: 'On ink, the dark seats card',
  render: () => (
    <Card surface="on-ink" style={{ maxWidth: '560px' }}>
      <h2>Seats</h2>
      <p>
        Everyone on the team is a seat. On Flock each seat is $29.00 a month, and a new
        seat starts when the person you invite joins.
      </p>
      <a style={{ color: 'var(--violet-on-dark)' }} href="/team">Open Team</a>
    </Card>
  ),
};

const activityRow = {
  padding: '14px',
  paddingLeft: 'var(--space-5)',
  paddingRight: 'var(--space-5)',
  borderTop: '1px solid var(--line-soft)',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '6px 14px',
  alignItems: 'baseline',
};

function ActivityRow({ time, title, detail, chip, chipTone }) {
  return (
    <div style={activityRow}>
      <span style={{ flex: 'none', width: '64px', minWidth: '64px', fontFamily: 'var(--font-mono)', color: 'var(--text-meta)', fontSize: '13px' }}>
        {time}
      </span>
      <span style={{ flex: '999 1 260px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: '3px' }}>
        <span style={{ fontWeight: 500 }}>{title}</span>
        <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>{detail}</span>
      </span>
      <Chip tone={chipTone}>{chip}</Chip>
    </div>
  );
}

export const Default = {
  name: 'Default, the activity log',
  render: () => (
    <Card style={{ gap: 0 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: '12px', padding: 'var(--space-4h) var(--space-5)' }}>
        <h2 style={headStyle}>What Ami did this morning</h2>
        <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>Every step is logged</span>
      </div>
      <ActivityRow time="10:42 AM" title="Drafted a refund reply for Nell Abara" detail="Found a duplicate $58.00 charge in Stripe." chip="Waiting for approval" chipTone="violet" />
      <ActivityRow time="10:38 AM" title={'Answered "How do I invite a teammate?"'} detail="Used the Notion page on seats and invites." chip="Sent alone" chipTone="green" />
      <ActivityRow time="10:21 AM" title="Matched a new export complaint to #212" detail="Same Safari export failure as 40 earlier messages." chip="Added to a flock" />
      <ActivityRow time="10:05 AM" title="Passed a contract question to a person" detail="House rule: legal topics go to a human." chip="Handed to Wren" chipTone="solid" />
      <ActivityRow time="9:47 AM" title="Drafted a plan change for Hana Morikawa" detail="Monthly to annual, with the prorated amount." chip="Waiting for approval" chipTone="violet" />
      <ActivityRow time="9:30 AM" title={'Answered "Where are my exports?"'} detail="Linked the Downloads page and the flock update." chip="Sent alone" chipTone="green" />
      <ActivityRow time="9:12 AM" title="Shooed 11 cold sales pitches" detail="None of them reached the inbox." chip="Sent alone" chipTone="green" />
    </Card>
  ),
};
