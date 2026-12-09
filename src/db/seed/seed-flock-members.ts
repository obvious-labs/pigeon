/**
 * The Bird Seed builder's flock-member domain (Q-6): each flock's member
 * conversations — the login loop's four open Bug fill, the answered rest
 * — with the member plans the Return-flight write-out reads. Split out of
 * seedWorkspace.ts per the audit's oversized-modules table; the section
 * body is the builder's original lines, verbatim, over the shared seed
 * context.
 */
import { FLOCKS, FLOCK_MEMBER_COMPANIES, type PigeonholeKey } from './data';
import { onDay, generatedName, pickEvery, lookup, firstName, ORGANIZATION_ID } from './helpers';
import type { SeedContext } from './context';

/** Section 2: flock member conversations (K-1, K-4, K-5). */
export function seedFlockMembers(ctx: SeedContext): void {
  // 2. Flock member conversations (K-1, K-4, K-5). The login loop members
  // are the open Bug fill (4 arrived today: "Growing: 4 of the 6 arrived
  // today"); every other flock member has been answered and marked done,
  // which is why the queues stay at the prototype counts while the flock
  // counts stay true.
  const FLOCK_MEMBER_SUBJECTS: Record<string, string[]> = {
    'flock-safari-export': [
      'Export button does nothing??',
      'CSV download broken on my Mac',
      "Can't export since yesterday",
      'Export to CSV fails on Safari',
      'No CSV file when I press Export',
      'The export button does nothing in Safari',
    ],
    'flock-dark-mode': [
      'Dark mode, please',
      'Any plans for a dark theme?',
      'Dark mode would save my eyes',
      'Please add a dark theme',
    ],
    'flock-login-loop': [
      'Login loop on mobile',
      'Sign in bounces back to the start',
      'Cannot stay signed in on my phone',
      'Login page reloads forever',
    ],
    'flock-vat-number': [
      'Invoices missing the VAT number',
      'Our invoice has no VAT number',
      'Need the VAT number on receipts',
      'Invoice without VAT ID',
    ],
    'flock-slack-notifications': [
      'Slack notifications arriving twice',
      'Every Slack ping comes twice',
      'Duplicate notifications in Slack',
      'Getting two pings for one message',
    ],
  };
  const FLOCK_MEMBER_HOLES: Record<string, PigeonholeKey> = {
    'flock-safari-export': 'bug',
    'flock-dark-mode': 'feature_request',
    'flock-login-loop': 'bug',
    'flock-vat-number': 'billing',
    'flock-slack-notifications': 'bug',
  };
  const FLOCK_MEMBER_DAYS: Record<string, (i: number) => Date> = {
    'flock-safari-export': (i) => onDay('2026-12-07', 8 + (i % 9), (i * 13) % 60),
    'flock-dark-mode': (i) => onDay('2026-10-05', 9 + (i % 8), (i * 17) % 60),
    'flock-login-loop': (i) =>
      i < 4 ? onDay('2026-12-08', 7 + i, 10 + i * 3) : onDay('2026-12-07', 14 + i, 0),
    'flock-vat-number': (i) => onDay('2026-10-14', 9 + (i % 8), (i * 11) % 60),
    'flock-slack-notifications': (i) => onDay('2026-10-15', 9 + (i % 8), (i * 19) % 60),
  };

  const flockMemberPlans = ctx.flockMemberPlans;
  const {
    messageRows,
    draftRows,
    activityRows,
    flockMemberRows,
    ensureCustomer,
    buildConversation,
    addIncoming,
  } = ctx;
  let generatedIndex = 0;

  for (const f of FLOCKS) {
    const subjects = lookup(FLOCK_MEMBER_SUBJECTS, f.id, 'flock');
    // K-4: the flock screen's teams chip counts distinct companies across the
    // members. Member i names company (i mod teamCount), so the first
    // teamCount members cover every company exactly once and the count the
    // chip draws matches the prototype.
    const teamCount = f.teamCount;
    for (let i = 0; i < f.memberCount; i++) {
      const quoted = f.quotedMembers[i];
      const name = quoted?.name ?? generatedName(generatedIndex++);
      const company = pickEvery(FLOCK_MEMBER_COMPANIES, i % teamCount);
      const base = quoted ? quoted.body : pickEvery(subjects, i);
      const suffix = Math.floor(i / subjects.length);
      const subject = suffix === 0 ? base : `${base} (${suffix + 1})`;
      const arrival = lookup(FLOCK_MEMBER_DAYS, f.id, 'flock')(i);
      const answered = f.allAnswered ? new Date(arrival.getTime() + 90 * 60 * 1000) : null;
      flockMemberPlans.push({
        flockId: f.id,
        conversationId: `${f.id}-member-${i + 1}`,
        name,
        company,
        subject,
        body: quoted
          ? quoted.body
          : `${subject} It started on ${arrival.toISOString().slice(0, 10)}.`,
        at: arrival,
        answeredAt: answered,
      });
    }
  }

  for (const plan of flockMemberPlans) {
    const customerId = ensureCustomer({
      name: plan.name,
      company: plan.company,
      firstAt: plan.at,
    }).id;
    buildConversation({
      id: plan.conversationId,
      hole: lookup(FLOCK_MEMBER_HOLES, plan.flockId, 'flock'),
      customerId,
      subject: plan.subject,
      body: plan.body,
      at: plan.at,
      status: plan.answeredAt ? 'done' : 'needs_you',
      conf: 93,
      snoozedUntil: null,
      lastMessageAt: plan.answeredAt ?? plan.at,
    });
    addIncoming(plan.conversationId, plan.body, plan.at);
    if (plan.answeredAt) {
      const reply = `Hi ${firstName(plan.name)}, thanks for writing in. The team is on it, and you will hear from us here the moment there is news.`;
      draftRows.push({
        id: `draft-${plan.conversationId}`,
        conversationId: plan.conversationId,
        body: reply,
        status: 'sent',
        sentAt: plan.answeredAt,
        createdAt: plan.answeredAt,
      });
      messageRows.push({
        id: `msg-${plan.conversationId}-out`,
        conversationId: plan.conversationId,
        organizationId: ORGANIZATION_ID,
        direction: 'outgoing',
        channel: 'gmail',
        body: reply,
        sentByType: 'ami',
        createdAt: plan.answeredAt,
      });
      activityRows.push({
        id: `act-${plan.conversationId}-sent`,
        organizationId: ORGANIZATION_ID,
        conversationId: plan.conversationId,
        action: 'sent',
        actorType: 'ami',
        createdAt: plan.answeredAt,
      });
    }
    flockMemberRows.push({
      id: `fm-${plan.conversationId}`,
      flockId: plan.flockId,
      conversationId: plan.conversationId,
      organizationId: ORGANIZATION_ID,
      createdAt: plan.at,
    });
  }
}
