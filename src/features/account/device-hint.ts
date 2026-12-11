/**
 * The device hint (issue #330): the one-line description a sessions row
 * shows. Parsed from the session's user agent, never from anything the
 * person typed. An absent or unparseable agent stays honest: "Unknown
 * device".
 */

export interface DeviceHint {
  /** The browser, e.g. "Chrome" — "Unknown browser" when not recognized. */
  browser: string;
  /** The operating system, e.g. "Mac" — "Unknown system" when not recognized. */
  os: string;
}

/**
 * The device a session's user agent names. Ordered checks, first match
 * wins: browsers embed each other's tokens (Chrome announces Safari, too),
 * so the more specific agent string is checked first.
 */
export function deviceHint(userAgent: string | null | undefined): DeviceHint {
  const agent = userAgent ?? '';
  return { browser: browserName(agent), os: operatingSystem(agent) };
}

/** The human sentence the sessions row shows, e.g. "Chrome on Mac". */
export function deviceHintSentence(hint: DeviceHint): string {
  return `${hint.browser} on ${hint.os}`;
}

function browserName(agent: string): string {
  if (/Edg\//.test(agent)) return 'Edge';
  if (/OPR\//.test(agent)) return 'Opera';
  if (/Firefox\//.test(agent)) return 'Firefox';
  if (/Chrome\//.test(agent)) return 'Chrome';
  if (/Safari\//.test(agent)) return 'Safari';
  return 'Unknown browser';
}

function operatingSystem(agent: string): string {
  if (/Windows/.test(agent)) return 'Windows';
  if (/iPhone|iPad/.test(agent)) return 'iPhone';
  if (/Android/.test(agent)) return 'Android';
  if (/Mac OS X/.test(agent)) return 'Mac';
  if (/Linux/.test(agent)) return 'Linux';
  return 'Unknown system';
}
