/**
 * The deadline for every network await (the /onboarding 504, T7, 2026-12-08):
 * a fetch that never settles — a hung gateway call, a black-holed webhook —
 * held a Vercel function open until it was killed at maxDuration, turning the
 * page into a 504. Every external call now races a deadline, so an await can
 * delay a response, never suspend it.
 */

/**
 * A deadline raced out: the await never settled inside its budget. Typed so a
 * caller can tell a timeout from a provider refusal (the github-failed reason
 * codes do exactly that) without matching on message strings.
 */
export class DeadlineError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DeadlineError';
  }
}

/**
 * Settles with the promise's outcome, or rejects with a DeadlineError carrying
 * `timeoutError()`'s message once `budgetMs` passes. The loser keeps running in
 * the background — its result is simply no longer waited on — so callers should
 * pass an abortable fetch where stopping the work matters.
 */
export async function raceDeadline<T>(
  promise: Promise<T>,
  budgetMs: number,
  timeoutError: () => Error,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new DeadlineError(timeoutError().message)), budgetMs);
  });
  try {
    return await Promise.race([promise, deadline]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * fetch behind a deadline: aborts the request when the budget runs out, so a
 * real socket stops instead of leaking. `fetchImpl` is injectable (tests run
 * offline) and may ignore the signal — the race still bounds the caller.
 */
export async function fetchWithDeadline(
  doFetch: typeof fetch,
  url: string,
  init: RequestInit,
  budgetMs: number,
  timeoutError: () => Error,
): Promise<Response> {
  const controller = new AbortController();
  const abort = setTimeout(() => controller.abort(), budgetMs);
  try {
    return await raceDeadline(
      doFetch(url, { ...init, signal: controller.signal }),
      budgetMs,
      timeoutError,
    );
  } finally {
    clearTimeout(abort);
  }
}
