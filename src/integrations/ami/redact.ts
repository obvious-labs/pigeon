/**
 * The redaction pass (issue #333, SOC 2 C1.1): customer text is not sent
 * to the model as-is. Common secret shapes — pasted API keys, bearer
 * tokens and JWTs, card-like numbers, government IDs, connection links
 * that embed a password — are replaced with typed placeholders before the
 * request leaves. Pure: the pass knows nothing about the gateway, and the
 * gateway is the only caller, so every model path (sorts, drafts, the
 * widget, the setup read, the catch-up cron) inherits it from one place.
 *
 * The pass is deliberately conservative: a pattern fires only on text
 * shaped like the secret it names (card-like numbers must pass the Luhn
 * check), so ordinary prose, order numbers and phone numbers pass through
 * byte-identical.
 */

/** The typed placeholders, one per secret kind the pass catches. */
export const REDACTION_PLACEHOLDERS = {
  apiKey: '[API key removed]',
  accessToken: '[Access token removed]',
  cardNumber: '[Card number removed]',
  governmentId: '[Government ID removed]',
  credentialLink: '[Connection link removed]',
  password: '[Password removed]',
} as const;

/**
 * Secret tokens with recognizable vendor prefixes. Each alternative is a
 * real token shape (the naughty-strings set): OpenAI and Anthropic keys,
 * AWS access key ids, GitHub tokens, Slack app tokens, Google API keys,
 * npm and GitLab personal tokens.
 */
const TOKEN_SHAPES = new RegExp(
  [
    'sk-ant-[A-Za-z0-9_-]{20,}',
    'sk-proj-[A-Za-z0-9_-]{20,}',
    'sk-[A-Za-z0-9_-]{20,}',
    'rk_[A-Za-z0-9_-]{20,}',
    'AKIA[0-9A-Z]{16}',
    'gh[pousr]_[A-Za-z0-9]{20,}',
    'github_pat_[A-Za-z0-9_]{20,}',
    'xox[baprs]-[A-Za-z0-9-]{10,}',
    'AIza[0-9A-Za-z_-]{35}',
    'glpat-[A-Za-z0-9_-]{20,}',
    'npm_[A-Za-z0-9]{30,}',
    'pypi-[A-Za-z0-9_-]{20,}',
    'dop_v1_[a-f0-9]{60,}',
    'shpat_[A-Za-z0-9]{30,}',
  ].join('|'),
  'g',
);

/**
 * Bearer credentials in the Authorization-header shape and JWTs: three
 * base64url segments with the eyJ signature header both real ones carry.
 */
const BEARER_SHAPE = /\bBearer\s+[A-Za-z0-9._~+/=-]{8,}\s*={0,2}/gi;
const JWT_SHAPE = /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g;

/**
 * A URL whose authority embeds credentials (postgres://user:pass@host/db,
 * https://token@example.com/...). Trailing sentence punctuation is left
 * for the surrounding prose, not swallowed into the placeholder.
 */
const CREDENTIAL_LINK_SHAPE =
  /[a-z][a-z0-9+.-]*:\/\/[^\s/:@]+:[^\s/@]+@[^\s<>"]*[^\s<>"',.;:!?)\]}]/g;

/**
 * A labeled secret pasted in the assignment shape the issue names:
 * "api_key: ...", "PASSWORD=...". A quoted value may hold spaces (a
 * passphrase); an unquoted one is a single run. The label is kept so the
 * draft can still speak about the field; only the value is replaced.
 */
const LABELED_SECRET_SHAPE =
  /(?<![A-Za-z])(api[_-]?key|apikey|access[_-]?token|secret|client[_-]?secret|private[_-]?key)(\s*[:=]\s*)(?:"([^"]{1,})"|'([^']{1,})'|([^\s"']{8,}))/gi;
const LABELED_PASSWORD_SHAPE =
  /(?<![A-Za-z])(password|passwd|pwd)(\s*[:=]\s*)(?:"([^"]{1,})"|'([^']{1,})'|([^\s"']{8,}))/gi;

/** The US social-security shape (the government ID the issue names). */
const SSN_SHAPE = /\b\d{3}-\d{2}-\d{4}\b/g;

/**
 * The Luhn check (the card industry's own checksum): a card-like number
 * fires the placeholder only when its digits pass, so order numbers,
 * invoice ids and phone numbers that merely look long stay untouched.
 */
export function luhnValid(digits: string): boolean {
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let value = digits.charCodeAt(i) - 48;
    if (double) {
      value *= 2;
      if (value > 9) value -= 9;
    }
    sum += value;
    double = !double;
  }
  return sum % 10 === 0;
}

/** Card-like runs: 13 to 19 digits, optionally grouped by spaces or dashes. */
const CARD_RUN_SHAPE = /\b\d(?:[\d -]{11,27})\d\b/g;

function redactCardRuns(text: string): string {
  return text.replace(CARD_RUN_SHAPE, (run) => {
    const digits = run.replace(/[\s-]/g, '');
    if (digits.length < 13 || digits.length > 19) return run;
    return luhnValid(digits) ? REDACTION_PLACEHOLDERS.cardNumber : run;
  });
}

/**
 * Redact one piece of text. Idempotent: placeholders contain none of the
 * shapes above, so redacting twice changes nothing.
 */
export function redactSensitiveText(text: string): string {
  const withoutSecrets = text
    .replace(CREDENTIAL_LINK_SHAPE, REDACTION_PLACEHOLDERS.credentialLink)
    .replace(JWT_SHAPE, REDACTION_PLACEHOLDERS.accessToken)
    .replace(BEARER_SHAPE, REDACTION_PLACEHOLDERS.accessToken)
    .replace(TOKEN_SHAPES, REDACTION_PLACEHOLDERS.apiKey)
    .replace(
      LABELED_SECRET_SHAPE,
      (_match, label: string, joiner: string) =>
        `${label}${joiner}${REDACTION_PLACEHOLDERS.apiKey}`,
    )
    .replace(
      LABELED_PASSWORD_SHAPE,
      (_match, label: string, joiner: string) =>
        `${label}${joiner}${REDACTION_PLACEHOLDERS.password}`,
    )
    .replace(SSN_SHAPE, REDACTION_PLACEHOLDERS.governmentId);
  return redactCardRuns(withoutSecrets);
}
