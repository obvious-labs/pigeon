/**
 * The GitHub App's authentication, in one place: the RS256 app JWT every
 * App-authenticated call mints, and the REST base and version header every
 * call shares. Lived in feedback-delivery, which made integrations/github
 * import from a consumer; the App's auth belongs to the App's package.
 */
import { createSign } from 'node:crypto';

/** GitHub's REST API root, the one place it is named. */
export const GITHUB_API_BASE = 'https://api.github.com';

/** The REST API version Pigeon pins. */
const GITHUB_API_VERSION = '2022-11-28';

/** Headers for one authenticated REST call as the App or its installation. */
export function githubApiHeaders(token: string): Record<string, string> {
  return {
    authorization: `Bearer ${token}`,
    accept: 'application/vnd.github+json',
    'x-github-api-version': GITHUB_API_VERSION,
  };
}

/**
 * Normalizes a stored PEM private key to the strict form node:crypto signs.
 * Secret stores mangle PEMs in every shape — escaped newlines, one flattened
 * single line, space-collapsed wraps — and OpenSSL refuses anything but the
 * 64-character body (ERR_OSSL_UNSUPPORTED), which surfaces downstream as a
 * connect failure. Strips the header/footer, removes every whitespace
 * character from the base64 body, re-chunks at 64 and re-wraps, so a
 * flattened key signs exactly like a properly formatted one. A value without
 * recognizable PEM markers is returned untouched and fails loudly at the
 * signer — never silently rewritten into a different key.
 */
export function normalizePem(privateKey: string): string {
  const pem = privateKey.replace(/\\n/g, '\n');
  const header = pem.match(/-----BEGIN [^-]+-----/)?.[0];
  const footer = pem.match(/-----END [^-]+-----/)?.[0];
  if (!header || !footer) return pem;
  const bodyStart = pem.indexOf(header) + header.length;
  const base64 = pem.slice(bodyStart, pem.indexOf(footer, bodyStart)).replace(/\s+/g, '');
  if (!base64) return pem;
  const chunked = (base64.match(/.{1,64}/g) ?? []).join('\n');
  return `${header}\n${chunked}\n${footer}`;
}

/** RS256 JSON Web Token for the GitHub App, good for ten minutes. */
export function appJwt(appId: string, privateKey: string, now: number = Date.now()): string {
  const header = { alg: 'RS256', typ: 'JWT' };
  const payload = {
    iat: Math.floor(now / 1000) - 60,
    exp: Math.floor(now / 1000) + 540,
    iss: appId,
  };
  const encode = (value: object): string =>
    Buffer.from(JSON.stringify(value)).toString('base64url');
  const input = `${encode(header)}.${encode(payload)}`;
  const signer = createSign('RSA-SHA256');
  signer.update(input);
  return `${input}.${signer.sign(normalizePem(privateKey)).toString('base64url')}`;
}
