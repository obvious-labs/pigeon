/**
 * Every word the answer and send states show, in one place (Q-5: copy is
 * edited once). The quoted words come from the answer prototype's drawn
 * states; the undrawn pairs use the audit's built-generic-words rule.
 */

export const AMI_COPY = {
  evidenceTitle: 'What Ami checked',
  draftHeading: "Ami's draft",
  approveAction: 'Approve and send',
  editAction: 'Edit draft',
  takeOverAction: 'Take it from here',
  retryAction: 'Try again',
  refreshAction: 'Refresh',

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
      ? "You took this one. Ami's draft is set aside."
      : `You took this one. Ami's draft and the $${refundAmountUsd.toFixed(2)} refund are set aside.`,

  composerLabel: (firstName: string): string => `Your reply to ${firstName}`,
  composerNote: (senderFirstName: string): string => `Sends from ${senderFirstName}, not from Ami.`,

  notSentTitle: 'The reply was not sent',
  /**
   * The failure words carry the connector's real reason when it gave one
   * (W-39); the generic words are only the fallback.
   */
  notSentWords: (reason: string | null): string =>
    reason ? `${reason} Try again.` : 'Gmail did not accept it. Try again.',

  cantBeDoneTitle: "That can't be done now",
  cantBeDoneWords: 'Refresh to see where this stands.',

  lowConfidenceTitle: "Ami isn't sure where this belongs",
  lowConfidenceWords: (alternativeName: string | null, holeName: string): string =>
    alternativeName
      ? `It could be ${alternativeName} or ${holeName}, so Ami didn't draft a reply. Move it if ${holeName} is wrong.`
      : `It could be ${holeName}, so Ami didn't draft a reply. Move it if ${holeName} is wrong.`,
  moveAction: 'Move',
  writeReplyAction: 'Write the reply',
  askStartingPointAction: 'Ask Ami for a starting point',

  pausedNote: 'Ami is paused. Write this one yourself.',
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
  } as Record<string, string>,

  handoffNoteTitle: 'Why Ami stepped back',
  handoffNoteFor: (firstName: string): string => `Handoff note for ${firstName}`,
  handoffRuleLabel: 'The rule',
  handoffFactsLabel: 'The facts',
  handoffWorthLabel: 'Worth knowing',

  whosOnItLabel: "Who's on it",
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
    default:
      return source.charAt(0).toUpperCase() + source.slice(1);
  }
}
