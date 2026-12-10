import { repoIsPublic } from '../../env';
import { PUBLIC_REPO_URL } from '../../core/shared/deploy-button';

export { repoIsPublic };

/**
 * The website's links to the open-source project, in one place, so a fork
 * or a repository move changes one file. The repository is private until
 * the open-source launch; GitHub links are gated on repoIsPublic()
 * (NEXT_PUBLIC_REPO_IS_PUBLIC, see src/env.ts) so a signed-out visitor
 * never links a 404, and launch day is a config flip, not an edit.
 * The URL itself lives in src/core/shared/deploy-button.ts (the deploy
 * button cannot import site code), re-homed here under its site name.
 */
export const GITHUB_URL = PUBLIC_REPO_URL;

/** The docs index on this site, rendered from docs/README.md. */
export const DOCS_URL = '/docs';

/** The self-hosting guide, where every "Self-host it" button lands. */
export const SELF_HOSTING_URL = '/docs/self-hosting';

/**
 * The AGPL-3.0 license text on gnu.org — canonical and readable while the
 * repository itself is private, so the license link is never gated.
 */
export const AGPL_URL = 'https://www.gnu.org/licenses/agpl-3.0.txt';

/**
 * True when href points into the Pigeon repository on GitHub (including
 * the docs' "Edit on GitHub" base, which is a GITHUB_URL/blob/main path).
 */
export function isRepoLink(href: string): boolean {
  return href === GITHUB_URL || href.startsWith(`${GITHUB_URL}/`);
}
