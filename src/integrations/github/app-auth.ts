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
  // Secret stores commonly hand the PEM through with escaped newlines.
  const pem = privateKey.replace(/\\n/g, '\n');
  return `${input}.${signer.sign(pem).toString('base64url')}`;
}
