/**
 * The website's links to the open-source project, in one place, so a fork
 * or a repository move changes one file. The repository is private until
 * the open-source launch; these links 404 for visitors until then, which is
 * why this branch ships with the launch, not before it.
 */
export const GITHUB_URL = 'https://github.com/obvious-labs/pigeon';

/** The docs folder's index in the repository. */
export const DOCS_URL = `${GITHUB_URL}/tree/main/docs`;

/** The self-hosting guide, where every "Self-host it" button lands. */
export const SELF_HOSTING_URL = `${GITHUB_URL}/blob/main/docs/self-hosting.md`;
