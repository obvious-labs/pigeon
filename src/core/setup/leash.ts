/**
 * The leash (W-9): from first sign-in until "Release Ami", Ami sorts incoming
 * mail but sends nothing. Every send path checks the gate before drafting a
 * send, so a workspace mid-setup cannot leak a reply.
 */

export interface LeashState {
  /** Set only when "Release Ami" finishes setup (W-9, W-10). */
  setupFinishedAt: Date | null;
}

export class AmiLeashedError extends Error {
  constructor() {
    super('Ami is on the leash: setup is not finished, so Ami sorts but sends nothing.');
    this.name = 'AmiLeashedError';
  }
}

/** True when Ami may send: setup is finished and not paused. */
export function amiMaySend(state: LeashState, now: Date = new Date()): boolean {
  return state.setupFinishedAt !== null && state.setupFinishedAt.getTime() <= now.getTime();
}

/** Throws AmiLeashedError while the workspace is unreleased. */
export function assertAmiMaySend(state: LeashState, now: Date = new Date()): void {
  if (!amiMaySend(state, now)) {
    throw new AmiLeashedError();
  }
}
