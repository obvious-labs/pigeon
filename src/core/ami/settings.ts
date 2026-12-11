/**
 * The tune-ami domain (T6, W-41..W-49): pause and resume Ami, house rules,
 * pigeonhole create and edit, autonomy changes, and the workspace rename.
 * Every mutation writes its activity-log line here, through the append-only
 * data-access insert — the log is the one record of who did what (W-42).
 */
import { recordActivity } from '@/data-access/ami';
import {
  countHouseRules,
  deleteHouseRule,
  getOrganizationRow,
  getPigeonholeAutonomy,
  insertHouseRule,
  insertPigeonhole,
  listMemberNames,
  listPigeonholeNameKeys,
  nextPigeonholeSortOrder,
  renameOrganization,
  setAmiPausedAt,
  setAmiReading,
  updatePigeonhole,
} from '@/data-access/ami';
import { listPigeonholes } from '@/data-access/setup';
import { recordSecurityEvent } from '@/data-access/security-events';
import { amiReadingChangedDetail } from '@/core/security/events';
import type { AnyDb } from '@/data-access/types';
import { isReservedHole, reservedAutonomyFor } from '@/core/ami/autonomy';
import { and, eq } from 'drizzle-orm';
import { pigeonhole } from '@/db/schema';

/** The autonomy levels the settings dialogs offer (W-45, W-46). */
export const AUTONOMY_LEVELS = ['draft_only', 'ask_first', 'send'] as const;
export type AutonomyLevel = (typeof AUTONOMY_LEVELS)[number];

export function isAutonomyLevel(value: string): value is AutonomyLevel {
  return (AUTONOMY_LEVELS as readonly string[]).includes(value);
}

/**
 * What Ami may read (issue #333): 'redact' (the default) replaces common
 * secret shapes with typed placeholders before every model request;
 * 'full' sends customer text as written. The gateway applies the choice;
 * the Ami screen's What Ami reads card writes it through the domain.
 */
export const AMI_READING_MODES = ['redact', 'full'] as const;
export type AmiReadingSetting = (typeof AMI_READING_MODES)[number];

function isAmiReadingMode(value: string): value is AmiReadingSetting {
  return (AMI_READING_MODES as readonly string[]).includes(value);
}

/** The setting's own words, as the card's pills draw them. */
export function amiReadingLabel(mode: AmiReadingSetting): string {
  return mode === 'redact' ? 'Redact sensitive details' : 'Send messages as written';
}

/** The guide line under the What Ami reads pills, per mode. */
export function amiReadingGuide(mode: AmiReadingSetting): string {
  if (mode === 'redact') {
    return (
      'API keys, passwords, access tokens, card numbers, government IDs and connection links ' +
      'are replaced with placeholders before a message is sent to the model.'
    );
  }
  return 'Messages are sent to the model exactly as a customer wrote them, with no redaction.';
}

/**
 * The two reserved behaviors the built-in Shooed and Needs-a-human holes
 * carry (W-48, W-8): Ami never drafts or sends there, so the settings
 * dialogs do not offer them a level — they render their own chip words.
 * The words below stay the vocabulary for values a client may echo back;
 * whether a hole IS reserved is its slug's decision (isReservedHole, W-8),
 * never this value check — workspaces that signed up before the server
 * guard stored Draft only on the reserved holes (the Dec 10 production
 * finding on #247).
 */
const RESERVED_AUTONOMY = ['never', 'no_reply'] as const;
type ReservedAutonomy = (typeof RESERVED_AUTONOMY)[number];

function isReservedAutonomy(value: string): value is ReservedAutonomy {
  return (RESERVED_AUTONOMY as readonly string[]).includes(value);
}

/** The non-member destinations the "Goes to" select offers (W-45). */
const GOES_TO_SPECIALS = ['ami', 'everyone', 'nobody', 'page'] as const;
type GoesToSpecial = (typeof GOES_TO_SPECIALS)[number];

function isGoesToSpecial(value: string): value is GoesToSpecial {
  return (GOES_TO_SPECIALS as readonly string[]).includes(value);
}

/** A rule is one sentence of up to 200 characters (W-44); 20 per workspace. */
export const RULE_MAX_LENGTH = 200;
const RULE_MAX_COUNT = 20;

/**
 * The destination a built-in hole's row shows when its goes_to column is
 * still unset (the seed's arrangement, W-8): the prototype's collective
 * and special destinations. A hole the workspace has edited carries its
 * own goes_to, so the fallback never masks a real choice. Pure.
 */
export function builtinGoesTo(nameKey: string): string | null {
  if (nameKey === 'how-to') return 'ami';
  if (nameKey === 'kind-words') return 'everyone';
  if (nameKey === 'shooed') return 'nobody';
  if (nameKey === 'urgent') return 'page';
  return null;
}

/** The prototype's row words use first names: "Kwame", not "Kwame Oyelaran". */
export function firstName(name: string): string {
  return name.split(' ')[0] ?? name;
}

/** The words the settings row draws for a hole's destination (W-45). */
export function goesToLabel(goesTo: string | null, ownerName: string | null): string {
  if (goesTo === 'ami') return 'Ami';
  if (goesTo === 'everyone') return 'Everyone';
  // CK-9: one word for the empty assignee everywhere — the list row and the
  // editor's select both say Unassigned.
  if (goesTo === 'nobody') return 'Unassigned';
  if (goesTo === 'page') return ownerName ? `${firstName(ownerName)}, by page` : 'By page';
  return ownerName ? firstName(ownerName) : 'Unassigned';
}

/** The chip words a hole's autonomy draws (W-45, W-8). */
export function autonomyLabel(autonomy: string): string {
  if (autonomy === 'draft_only') return 'Draft only';
  if (autonomy === 'ask_first') return 'Ask first';
  if (autonomy === 'send') return 'Send';
  if (autonomy === 'never') return 'Never Ami';
  if (autonomy === 'no_reply') return 'No reply';
  return autonomy;
}

/** The autonomy guide line under the segmented control, per level. */
export function autonomyGuide(level: AutonomyLevel): string {
  if (level === 'draft_only') {
    return 'Ami writes a draft and waits for a person to send it.';
  }
  if (level === 'ask_first') {
    return 'Ami sends after one tap of approval.';
  }
  return 'Ami replies on its own and logs what it did.';
}

/** The secondary guide line, per level. */
export function autonomyPickGuide(level: AutonomyLevel): string {
  if (level === 'draft_only') {
    return 'Pick it when a wrong reply would cost money or trust.';
  }
  if (level === 'ask_first') {
    return "Pick it while you are still checking Ami's replies here.";
  }
  return 'Pick it when the replies need no check.';
}

/**
 * The collapsed name key a pigeonhole name compares on (W-47): letters and
 * digits, lowercased — so "billing", "Billing" and "B ILL ing" collide.
 * Stored nameKeys carry hyphens ("feature-request"); the collision check
 * collapses both sides, so any spacing or case of the same words is taken.
 */
function pigeonholeNameKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/** Whether any existing hole's key collides with the candidate's. */
async function nameKeyTaken(
  db: AnyDb,
  organizationId: string,
  candidateKey: string,
  exceptId?: string,
): Promise<boolean> {
  const keys = await listPigeonholeNameKeys(db, organizationId);
  return keys.some(
    (hole) => hole.id !== exceptId && pigeonholeNameKey(hole.nameKey) === candidateKey,
  );
}

export class RuleTooLongError extends Error {
  constructor() {
    super('That rule is too long. Keep it to one sentence of up to 200 characters.');
    this.name = 'RuleTooLongError';
  }
}

export class RuleNotOneSentenceError extends Error {
  constructor() {
    super('That rule is more than one sentence. Keep it to one sentence of up to 200 characters.');
    this.name = 'RuleNotOneSentenceError';
  }
}

export class RuleEmptyError extends Error {
  constructor() {
    super('Write the rule first.');
    this.name = 'RuleEmptyError';
  }
}

/**
 * Whether the rule text carries a second sentence (W-44): a sentence
 * terminator followed by whitespace and a new sentence's start — a
 * capital, a digit or a quote. "Use the U.S. spelling in every reply."
 * stays one sentence (the dot after the abbreviation is followed by a
 * lowercase word), while "Never offer a discount. Always be kind." is
 * refused. Pure; the client pre-check shares it.
 */
export function ruleHasSecondSentence(text: string): boolean {
  const body = text.trim().replace(/[.!?]+[\s]*$/, '');
  return /[.!?]\s+["“'A-Z0-9]/.test(body);
}

export class RuleLimitReachedError extends Error {
  constructor() {
    super(`A workspace can hold at most ${RULE_MAX_COUNT} rules.`);
    this.name = 'RuleLimitReachedError';
  }
}

export class PigeonholeNameTakenError extends Error {
  constructor() {
    super('Another pigeonhole has that name. Pick a different one.');
    this.name = 'PigeonholeNameTakenError';
  }
}

/**
 * A-11: the reserved holes (Shooed's No reply, Needs a human's Never Ami)
 * have no level to set — Ami never drafts or sends there — so an autonomy
 * change on one is refused in the chip's own words.
 */
export class ReservedAutonomyError extends Error {
  constructor(holeName: string, reserved: string) {
    super(
      `${holeName} is ${autonomyLabel(reserved)}. Ami never drafts or sends there, so there is no autonomy level to set.`,
    );
    this.name = 'ReservedAutonomyError';
  }
}

/** A-18: a pigeonhole's destination must be a member of the same workspace. */
export class GoesToNotMemberError extends Error {
  constructor() {
    super('Pick a person from this workspace.');
    this.name = 'GoesToNotMemberError';
  }
}

/**
 * A-18: whether a member-id destination belongs to this workspace. The
 * dialogs list members of the caller's workspace only, so a foreign id can
 * only arrive from a stale or forged request — refused, not stored.
 */
async function isMemberOf(db: AnyDb, organizationId: string, userId: string): Promise<boolean> {
  const members = await listMemberNames(db, organizationId);
  return members.some((member) => member.id === userId);
}

export class WorkspaceNameEmptyError extends Error {
  constructor() {
    super('The workspace needs a name.');
    this.name = 'WorkspaceNameEmptyError';
  }
}

/** Add a house rule in plain words (W-44), logging the change. */
export async function addHouseRule(
  db: AnyDb,
  input: { organizationId: string; userId: string | null; text: string },
): Promise<void> {
  const text = input.text.trim();
  // W-44's checker findings: an empty submit and a two-sentence rule each
  // drew no refusal at all. Both are refused here, with their own words —
  // the domain is the source of truth; the form pre-checks for instant
  // feedback and must stay in step with these classes.
  if (text.length === 0) {
    throw new RuleEmptyError();
  }
  if (ruleHasSecondSentence(text)) {
    throw new RuleNotOneSentenceError();
  }
  if (text.length > RULE_MAX_LENGTH) {
    throw new RuleTooLongError();
  }
  const count = await countHouseRules(db, input.organizationId);
  if (count >= RULE_MAX_COUNT) {
    throw new RuleLimitReachedError();
  }
  // The rule and its log line commit together or not at all.
  await db.transaction(async (tx) => {
    await insertHouseRule(tx, {
      organizationId: input.organizationId,
      text,
      createdById: input.userId,
    });
    await recordActivity(tx, {
      organizationId: input.organizationId,
      conversationId: null,
      action: 'edited',
      detail: 'House rule added.',
      actorType: input.userId ? 'user' : 'ami',
      actorUserId: input.userId,
    });
  });
}

/** Remove a house rule (W-44), logging the change. */
export async function removeHouseRule(
  db: AnyDb,
  input: { organizationId: string; userId: string | null; ruleId: string },
): Promise<void> {
  // The removal and its log line commit together or not at all.
  const removed = await db.transaction(async (tx) => {
    const deleted = await deleteHouseRule(tx, input.organizationId, input.ruleId);
    if (!deleted) {
      return false;
    }
    await recordActivity(tx, {
      organizationId: input.organizationId,
      conversationId: null,
      action: 'edited',
      detail: 'House rule removed.',
      actorType: input.userId ? 'user' : 'ami',
      actorUserId: input.userId,
    });
    return true;
  });
  if (!removed) {
    return;
  }
}

/**
 * Pause Ami (W-43): the switch goes off, every screen shows "Ami is
 * paused", and the log records who paused it. Messages keep being sorted.
 */
export async function pauseAmi(
  db: AnyDb,
  input: { organizationId: string; userId: string | null; at: Date },
): Promise<void> {
  // The pause and its log line commit together or not at all.
  await db.transaction(async (tx) => {
    await setAmiPausedAt(tx, input.organizationId, input.at);
    await recordActivity(tx, {
      organizationId: input.organizationId,
      conversationId: null,
      action: 'edited',
      detail: 'Ami paused. Messages are still sorted, and nothing is drafted or sent.',
      actorType: input.userId ? 'user' : 'ami',
      actorUserId: input.userId,
    });
  });
}

/** Resume Ami (W-43), logging the change. */
export async function resumeAmi(
  db: AnyDb,
  input: { organizationId: string; userId: string | null; at: Date },
): Promise<void> {
  // The resume and its log line commit together or not at all.
  await db.transaction(async (tx) => {
    await setAmiPausedAt(tx, input.organizationId, null);
    await recordActivity(tx, {
      organizationId: input.organizationId,
      conversationId: null,
      action: 'edited',
      detail: 'Ami resumed.',
      actorType: input.userId ? 'user' : 'ami',
      actorUserId: input.userId,
    });
  });
}

/**
 * Set what Ami may read (issue #333): the workspace's redaction choice,
 * applied by the gateway on the very next model call. The change and its
 * log line commit together, like every settings mutation here.
 */
export async function setAmiReadingMode(
  db: AnyDb,
  input: { organizationId: string; userId: string | null; reading: AmiReadingSetting },
): Promise<void> {
  // The domain is the source of truth for the closed set (the W-44 shape):
  // a client that echoes back an unknown value is refused, not stored.
  if (!isAmiReadingMode(input.reading)) {
    throw new Error(`Unknown what-Ami-reads value: ${input.reading}`);
  }
  // A save that re-applies the choice already stored changed nothing, so it
  // writes nothing and logs nothing (the safeguard walk's no-op finding on
  // #331): an event line that reads "was set" with no change behind it is
  // noise the log's readers cannot trust.
  const current = await getOrganizationRow(db, input.organizationId);
  if (current?.amiReading === input.reading) {
    return;
  }
  await db.transaction(async (tx) => {
    await setAmiReading(tx, input.organizationId, input.reading);
    await recordActivity(tx, {
      organizationId: input.organizationId,
      conversationId: null,
      action: 'edited',
      detail:
        input.reading === 'redact'
          ? 'Ami now reads redacted messages: sensitive details are replaced before anything is sent to the model.'
          : 'Ami now reads messages as written, with no redaction before they are sent to the model.',
      actorType: input.userId ? 'user' : 'ami',
      actorUserId: input.userId,
    });
    // The security log's own line (issue #331), same transaction: what the
    // model may read is a security-relevant setting, so it is audited
    // separately from the activity feed.
    await recordSecurityEvent(tx, {
      organizationId: input.organizationId,
      action: 'ami_reading_changed',
      detail: amiReadingChangedDetail(input.reading),
      actorUserId: input.userId,
    });
  });
}

/**
 * Change one pigeonhole's autonomy level (W-46): the change takes effect on
 * the next message, and the log records it. Reserved behaviors (Shooed's
 * no-reply, Needs a human's never-Ami) are not levels and cannot be set —
 * the refusal carries the chip's own words (A-11, W-48).
 */
export async function setPigeonholeAutonomy(
  db: AnyDb,
  input: {
    organizationId: string;
    pigeonholeId: string;
    pigeonholeName: string;
    level: string;
    userId: string | null;
  },
): Promise<void> {
  if (!isAutonomyLevel(input.level)) {
    throw new Error(`Unknown autonomy level: ${input.level}`);
  }
  // The hole's own identity decides whether its behavior is reserved
  // (A-11): Shooed and Needs a human are refused, not written — by slug,
  // not by stored level, so a legacy Draft only on one cannot slip the
  // refusal (the Dec 10 production finding on #247).
  const holes = await listPigeonholes(db, input.organizationId);
  const hole = holes.find((candidate) => candidate.id === input.pigeonholeId);
  if (!hole) {
    throw new Error(`Unknown pigeonhole: ${input.pigeonholeId}`);
  }
  if (isReservedHole(hole.nameKey)) {
    throw new ReservedAutonomyError(hole.name, reservedAutonomyFor(hole.nameKey) ?? hole.autonomy);
  }
  // The autonomy change and its log line commit together or not at all.
  await db.transaction(async (tx) => {
    // A level that actually moves marks the hole tuned (CK-2 retest, Dec
    // 2026): the setup release never rewrites a tuned hole, even when the
    // team later returns it to its starting level. Re-saving the level it
    // already carries is not a tuning.
    const current = await getPigeonholeAutonomy(tx, {
      organizationId: input.organizationId,
      pigeonholeId: input.pigeonholeId,
    });
    await updatePigeonhole(tx, input.organizationId, input.pigeonholeId, {
      autonomy: input.level,
      ...(current === null || current !== input.level ? { tuned: true } : {}),
    });
    await recordActivity(tx, {
      organizationId: input.organizationId,
      conversationId: null,
      action: 'edited',
      detail: `Autonomy for ${input.pigeonholeName} set to ${autonomyLabel(input.level)}.`,
      actorType: input.userId ? 'user' : 'ami',
      actorUserId: input.userId,
    });
  });
}

/**
 * Edit a pigeonhole's description, destination and level (W-45, W-46).
 * A description change is how Ami's sorting changes (W-45), so the log
 * line says so. The name is editable too; a taken name is refused (W-47).
 * The nameKey is immutable after create (A-2): it is the string the Ami
 * pipeline and the /inbox/<nameKey> queue URLs look the hole up by, so an
 * edit never rewrites it — only addPigeonhole mints one. A destination
 * that is not a member of this workspace is refused (A-18).
 */
export async function editPigeonhole(
  db: AnyDb,
  input: {
    organizationId: string;
    pigeonholeId: string;
    name: string;
    description: string;
    /** A member id, a special destination, or null (the owner handles it). */
    goesTo: string | null;
    /**
     * The level to set, or null to leave autonomy untouched. A reserved
     * hole (Shooed, Needs a human) has no level to set — its behavior is
     * the product's chip word — so a save that omits autonomy is the
     * normal edit for it, and sending a real level for it is refused with
     * the chip's own words (A-11). A hole's own row decides reservedness.
     */
    autonomy: string | null;
    userId: string | null;
  },
): Promise<void> {
  const name = input.name.trim();
  if (name.length === 0) {
    throw new PigeonholeNameTakenError();
  }
  if (
    input.autonomy !== null &&
    !isAutonomyLevel(input.autonomy) &&
    !isReservedAutonomy(input.autonomy)
  ) {
    throw new Error(`Unknown autonomy level: ${input.autonomy}`);
  }
  // input.autonomy === null: no level in this save — leave the stored
  // behavior (a reserved hole's chip included) exactly as it is.
  if (await nameKeyTaken(db, input.organizationId, pigeonholeNameKey(name), input.pigeonholeId)) {
    throw new PigeonholeNameTakenError();
  }
  // A member destination owns the hole (goesTo null, ownerId set); a
  // special destination (Ami, Everyone, Nobody) leaves it ownerless.
  const goesTo = input.goesTo !== null && isGoesToSpecial(input.goesTo) ? input.goesTo : null;
  const ownerId = input.goesTo !== null && !isGoesToSpecial(input.goesTo) ? input.goesTo : null;
  if (ownerId !== null && !(await isMemberOf(db, input.organizationId, ownerId))) {
    throw new GoesToNotMemberError();
  }
  // CK-4: the log line says what actually changed. The old row decides —
  // an autonomy-only edit must not read "edited … by the new description".
  const existing = await db
    .select()
    .from(pigeonhole)
    .where(
      and(
        eq(pigeonhole.organizationId, input.organizationId),
        eq(pigeonhole.id, input.pigeonholeId),
      ),
    );
  const before = existing[0];
  if (!before) {
    throw new Error(`no pigeonhole ${input.pigeonholeId} in workspace ${input.organizationId}`);
  }
  const descriptionChanged = before.description !== input.description.trim();
  const nameChanged = before.name !== name;
  // A-11: a reserved behavior (Shooed, Needs a human) is the product's
  // chip word, not a level the dialog offers — a save that names one keeps
  // the hole's own behavior, and a save that aims a real level at a
  // reserved hole is refused in the chip's own words. Reservedness is the
  // slug's decision, not the stored level's: a legacy Draft only on a
  // reserved hole must not turn the refusal off (the Dec 10 production
  // finding on #247).
  const reserved = isReservedHole(before.nameKey);
  const reservedBehavior = reservedAutonomyFor(before.nameKey) ?? before.autonomy;
  if (reserved && input.autonomy !== null && !isReservedAutonomy(input.autonomy)) {
    throw new ReservedAutonomyError(before.name, reservedBehavior);
  }
  const autonomyChanged =
    input.autonomy !== null && !reserved && before.autonomy !== input.autonomy;
  // The edit and its log line commit together or not at all. No nameKey in
  // the patch: the key is immutable after create (A-2).
  await db.transaction(async (tx) => {
    // The Edit dialog submits the level on every save (CK-2 retest, Dec
    // 2026): mark the hole tuned only when the level actually moves, the
    // same rule the autonomy pills follow.
    const current = await getPigeonholeAutonomy(tx, {
      organizationId: input.organizationId,
      pigeonholeId: input.pigeonholeId,
    });
    await updatePigeonhole(tx, input.organizationId, input.pigeonholeId, {
      name,
      description: input.description.trim(),
      ownerId,
      goesTo,
      ...(reserved || input.autonomy === null
        ? {}
        : {
            autonomy: input.autonomy,
            ...(current === null || current !== input.autonomy ? { tuned: true } : {}),
          }),
    });
    const sentences: string[] = [];
    if (descriptionChanged) {
      sentences.push(`Pigeonhole ${name} edited. Ami sorts new messages by the new description.`);
    }
    if (autonomyChanged && input.autonomy !== null) {
      sentences.push(`Autonomy for ${name} set to ${autonomyLabel(input.autonomy)}.`);
    }
    if (nameChanged) {
      sentences.push(`Pigeonhole ${before.name} renamed to ${name}.`);
    }
    if (sentences.length === 0) {
      // Only the destination changed (or nothing did): the line names the
      // routing, not a description edit that never happened.
      sentences.push(`Pigeonhole ${name} edited.`);
    }
    await recordActivity(tx, {
      organizationId: input.organizationId,
      conversationId: null,
      action: 'edited',
      detail: sentences.join(' '),
      actorType: input.userId ? 'user' : 'ami',
      actorUserId: input.userId,
    });
  });
}

/**
 * Add a pigeonhole (W-47): it is added last with its own color, gets its
 * inbox queue by existing, and starts at Draft only. A name that is taken
 * in any case or spacing is refused.
 */
export async function addPigeonhole(
  db: AnyDb,
  input: {
    organizationId: string;
    name: string;
    description: string;
    /** A member id, a special destination, or null (the owner handles it). */
    goesTo: string | null;
    /** The level the Autonomy picker shows; untouched, the hole starts at
     * Draft only (W-47, Dec 10 decision: the picker is honored on create). */
    autonomy?: AutonomyLevel;
    userId: string | null;
  },
): Promise<{ id: string; name: string }> {
  const name = input.name.trim();
  if (name.length === 0) {
    throw new PigeonholeNameTakenError();
  }
  const nameKey = pigeonholeNameKey(name);
  if (await nameKeyTaken(db, input.organizationId, nameKey)) {
    throw new PigeonholeNameTakenError();
  }
  const sortOrder = await nextPigeonholeSortOrder(db, input.organizationId);
  // W-47 (Dec 10 decision): a new hole starts at the level the Autonomy
  // picker shows; the picker untouched means Draft only, the old default.
  const autonomy: AutonomyLevel = input.autonomy ?? 'draft_only';
  // A member destination owns the hole (goesTo null, ownerId set); a
  // special destination (Ami, Everyone, Nobody) leaves it ownerless.
  const goesTo = input.goesTo !== null && isGoesToSpecial(input.goesTo) ? input.goesTo : null;
  const ownerId = input.goesTo !== null && !isGoesToSpecial(input.goesTo) ? input.goesTo : null;
  if (ownerId !== null && !(await isMemberOf(db, input.organizationId, ownerId))) {
    throw new GoesToNotMemberError();
  }
  // The new hole and its log line commit together or not at all.
  const inserted = await db.transaction(async (tx) => {
    const created = await insertPigeonhole(tx, {
      organizationId: input.organizationId,
      name,
      nameKey,
      description: input.description.trim(),
      ownerId,
      goesTo,
      autonomy,
      color: 'custom',
      sortOrder,
    });
    await recordActivity(tx, {
      organizationId: input.organizationId,
      conversationId: null,
      action: 'edited',
      detail: `Pigeonhole ${name} added. It starts at ${autonomyLabel(autonomy)}.`,
      actorType: input.userId ? 'user' : 'ami',
      actorUserId: input.userId,
    });
    return created;
  });
  return { id: inserted.id, name: inserted.name };
}

/**
 * Rename the workspace (W-49): the new name shows everywhere at once,
 * because every screen reads the one organization row.
 */
export async function renameWorkspace(
  db: AnyDb,
  input: { organizationId: string; name: string; userId: string | null },
): Promise<void> {
  const name = input.name.trim();
  if (name.length === 0) {
    throw new WorkspaceNameEmptyError();
  }
  // The rename and its log line commit together or not at all.
  await db.transaction(async (tx) => {
    await renameOrganization(tx, input.organizationId, name);
    await recordActivity(tx, {
      organizationId: input.organizationId,
      conversationId: null,
      action: 'edited',
      detail: `Workspace renamed to ${name}.`,
      actorType: input.userId ? 'user' : 'ami',
      actorUserId: input.userId,
    });
  });
}

/** The destination options one dialog offers: the members, then the specials. */
export async function listGoesToOptions(
  db: AnyDb,
  organizationId: string,
): Promise<Array<{ value: string; label: string }>> {
  const members = await listMemberNames(db, organizationId);
  return [
    ...members.map((m) => ({ value: m.id, label: m.name })),
    { value: 'ami', label: 'Ami' },
    { value: 'everyone', label: 'Everyone' },
    { value: 'nobody', label: 'Unassigned' },
  ];
}
