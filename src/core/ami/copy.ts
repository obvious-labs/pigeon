/**
 * Every word the answer and send states show, in one place (Q-5: copy is
 * edited once). The quoted words come from the answer prototype's drawn
 * states; the undrawn pairs use the audit's built-generic-words rule.
 */
import { MODEL_DOWN, notSentWords } from '@/core/shared/error-words';

export const AMI_COPY = {
  evidenceTitle: 'What Ami checked',
  draftHeading: 'Ami\u2019s draft',
  approveAction: 'Approve and send',
  editAction: 'Edit draft',
  takeOverAction: 'Take it from here',
  retryAction: 'Try again',
  refreshAction: 'Refresh',
  /** The person's send of Ami's draft under Draft only (AL-1): the primary
   * action where Approve and send cannot stand — the send is theirs (W-28). */
  sendAction: 'Send',

  refundCheckLine: (amountUsd: number): string =>
    `Also refund $${amountUsd.toFixed(2)} in Stripe when this sends`,

  sentBanner: 'Sent, and the refund is on its way',
  /** The send-without-refund banner: the refund words would be a guess (W-39). */
  sentReplyBanner: 'Sent',
  undoLabel: (seconds: number): string => `Undo (${seconds})`,

  refundDoneTitle: (amountUsd: number): string => `Refunded $${amountUsd.toFixed(2)} in Stripe`,
  refundDoneWords: (firstName: string): string =>
    `It should reach ${firstName}'s card in 3 to 5 business days.`,

  takenOverLine: (refundAmountUsd: number | null): string =>
    refundAmountUsd === null
      ? 'You took this one. Ami\u2019s draft is set aside.'
      : `You took this one. Ami\u2019s draft and the $${refundAmountUsd.toFixed(2)} refund are set aside.`,

  composerLabel: (firstName: string): string => `Your reply to ${firstName}`,
  composerNote: (senderFirstName: string): string => `Sends from ${senderFirstName}, not from Ami.`,

  notSentTitle: 'The reply was not sent',
  /**
   * The failure words follow the error wording pattern (woc_er7): the
   * connector's real reason leads when it gave one (W-39), the generic
   * words are only the fallback, and the honest cost clause and the one
   * action follow. The words live in core/shared/error-words; this alias
   * keeps the answer-screen call sites on the one module.
   */
  notSentWords,

  cantBeDoneTitle: "That can't be done now",
  cantBeDoneWords: 'Refresh to see where this stands.',

  // A-15: a late Undo is a real answer to the person's tap, not silence —
  // the window closed while the request was in flight, and the reply is
  // on its way (or gone). The words say which, and what to do.
  tooLateTitle: 'The undo window has closed',
  tooLateWords: 'The reply already went out. Follow up in the thread if it needs correcting.',

  // A-15: a refund above the cap is refused with words a person can act
  // on — the approval edge used to throw raw here (Q-4). The send itself
  // is untouched; only the refund is refused.
  refundOverCapTitle: 'The refund is above the cap',
  refundOverCapWords:
    'Ami can refund up to $200. Approve the send without the refund, or handle the refund yourself in Stripe.',

  // AL-1: Draft only promises the person makes the send — Ami's draft
  // never goes out on a tap. The words name the promise and the two acts
  // that remain.
  draftOnlySendTitle: 'Draft only means you send it',
  draftOnlySendWords:
    'Ami wrote this draft, but this pigeonhole is set to Draft only — the send is yours. Edit the draft and send it yourself, or take it from here.',

  // W-44's honesty note: a model outage is not a refusal. The words follow
  // the error wording pattern (woc_er7) and live in core/shared/error-words.
  modelDownTitle: MODEL_DOWN.title,
  modelDownWords: MODEL_DOWN.words,

  lowConfidenceTitle: "Ami isn't sure where this belongs",
  lowConfidenceWords: (alternativeName: string | null, holeName: string): string =>
    alternativeName
      ? `It could be ${alternativeName} or ${holeName}, so Ami didn't draft a reply. Move it if ${holeName} is wrong.`
      : `It could be ${holeName}, so Ami didn't draft a reply. Move it if ${holeName} is wrong.`,
  moveAction: 'Move',
  writeReplyAction: 'Write the reply',
  askStartingPointAction: 'Ask Ami for a starting point',

  pausedNote: 'Ami is paused. Write this one yourself.',
  /**
   * A-14: the words a queued send carries when Ami was paused before its
   * dispatch ran (W-43's promise: nothing is drafted or sent). The draft
   * is not lost — Try again sends it once Ami is back.
   */
  pausedSendFailure: 'Ami was paused, so this reply did not send. Try again when Ami is back.',
  /** The sidebar status line while the open hole pauses Ami (built-generic words). */
  sidebarPausedNote: (holeName: string): string => `Paused in ${holeName}.`,

  /** The "who" of an outgoing Ami message in the thread (W-24). */
  amiReplyAuthor: 'Ami at Bird Seed',
  approvedByContext: (firstName: string): string => `approved by ${firstName}`,

  /** The undo window: seconds an approved reply waits before it goes out (W-24). */
  undoWindowSeconds: 10,

  // --- The handoff states (W-34..W-38), drawn in handoff.html -------------

  /** The queue row's reason chip, from the handoff's reason value (W-34). */
  handoffReasonChip: {
    contract_question: 'Contract question',
    upset_twice: 'Upset twice',
    legal_and_security: 'Legal and security',
    // W-3: Ami promised a person would follow up; a person owes the reply.
    // A visitor-initiated handoff records no reason (PR #199).
    ami_stepped_back: 'Ami stepped back',
  } as Record<string, string>,

  handoffNoteTitle: 'Why Ami stepped back',
  handoffNoteFor: (firstName: string): string => `Handoff note for ${firstName}`,
  handoffRuleLabel: 'The rule',
  handoffFactsLabel: 'The facts',
  handoffWorthLabel: 'Worth knowing',

  whosOnItLabel: 'Who\u2019s on it',
  /** The details row for the suggested teammate, before anyone loops them in. */
  suggestedByAmiRole: 'suggested by Ami',
  /** The details row once a person looped them in — nobody is emailed (W-38). */
  loopedInByRole: (actorFirstName: string): string => `looped in by ${actorFirstName}`,
  ownerRole: 'owner',

  loopInAction: (firstName: string): string => `Loop in ${firstName}`,
  loopedInLine: (firstName: string): string => `${firstName} is looped in. Nobody was emailed.`,
  loopInLogLine: (time: string, actorFirstName: string, firstName: string): string =>
    `${time}. ${actorFirstName} looped in ${firstName}. Nobody was emailed.`,

  /** The handoff composer's send and cancel labels (handoff.html). */
  handoffSendAction: 'Send reply',
  cancelAction: 'Cancel',

  /** The header chip once a human's reply went out (handoff.html, sent-by-wren). */
  sentByChip: (firstName: string): string => `Sent by ${firstName}`,
  /** The reply bar's status after a human's reply went out (handoff.html). */
  sentByLine: (firstName: string, time: string, holeName: string): string =>
    `Sent by ${firstName} at ${time}. It stays in ${holeName} until you press Done.`,
} as const;

/** The evidence card's source label for a fact's connector source (W-22). */
export function factSourceLabel(source: string): string {
  switch (source) {
    case 'stripe':
      return 'Stripe';
    case 'notion':
      return 'Notion';
    case 'github':
      return 'GitHub';
    case 'slack':
      return 'Slack';
    case 'gmail':
      return 'History';
    case 'pigeon-docs':
      return 'Pigeon docs';
    default:
      return source.charAt(0).toUpperCase() + source.slice(1);
  }
}

/**
 * The Ami screen's "What Ami can read and do" sentences (fidelity row 7):
 * the prototype describes each connector in a sentence instead of the
 * bare identifier the build drew. The sentences derive from the
 * workspace's own connector rows — the scopes and account the consent
 * callback stored — so the words stay true to the rows. The prototype's
 * order is Notion, Past replies, Stripe, GitHub, Slack, Gmail; the chat
 * widget is omitted (Ami does not read the widget). Pure functions only.
 */

export interface AmiCapabilityRow {
  id: string;
  name: string;
  detail: string;
}

/** The display order the prototype draws, by connector kind. */
const CAPABILITY_ORDER = ['notion', 'stripe', 'github', 'slack', 'gmail'] as const;

/** The display name each connector kind draws. */
const CAPABILITY_NAMES: Record<string, string> = {
  notion: 'Notion',
  stripe: 'Stripe',
  github: 'GitHub',
  slack: 'Slack',
  gmail: 'Gmail',
};

/** The sentence one connector kind draws, from its own row. */
function capabilitySentence(
  kind: string,
  row: { scopes: string | null; externalAccount: string | null; lastSyncedAt: Date | null },
): string {
  switch (kind) {
    case 'notion': {
      // The prototype appends the sync freshness to the page count.
      const pages = row.externalAccount ?? 'the workspace';
      return row.lastSyncedAt ? `${pages}, synced just now` : pages;
    }
    case 'stripe':
      return 'Read charges, refund up to $200';
    case 'github':
      return 'Read pull requests, open and link issues';
    case 'slack':
      return 'Read shared channels, post in #support';
    case 'gmail':
      return row.externalAccount ? `Send as ${row.externalAccount}` : 'Send as the support address';
    default:
      return row.scopes ?? row.externalAccount ?? '';
  }
}

/**
 * The sort's own activity-log line (#281's fix): the destination hole's
 * NAME, never its raw id — the summary headline already names the hole,
 * so the detail must not read a UUID. A hole that vanished between the
 * model's choice and this write falls back to honest words, not a UUID.
 */
export function sortDetailLine(pigeonholeName: string | null, confidence: number): string {
  return `Sorted into ${pigeonholeName ?? 'a deleted pigeonhole'}, ${confidence}% sure.`;
}

/**
 * The capability rows the Ami screen draws, in the prototype's order,
 * with the static "Past replies" row the prototype inserts after Notion.
 */
export function capabilityRows(
  connectors: Array<{
    kind: string;
    scopes: string | null;
    externalAccount: string | null;
    lastSyncedAt: Date | null;
  }>,
): AmiCapabilityRow[] {
  const byKind = new Map(connectors.map((connector) => [connector.kind, connector]));
  const rows: AmiCapabilityRow[] = [];
  for (const kind of CAPABILITY_ORDER) {
    const connector = byKind.get(kind);
    if (connector) {
      rows.push({
        id: kind,
        name: CAPABILITY_NAMES[kind] ?? kind,
        detail: capabilitySentence(kind, connector),
      });
      if (kind === 'notion') {
        rows.push({
          id: 'past-replies',
          name: 'Past replies',
          detail: 'Learns your tone from the team',
        });
      }
    }
  }
  return rows;
}
