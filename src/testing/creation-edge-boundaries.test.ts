import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * The workspace-creation edge guard (S-3, the account-deletion re-walk's
 * F-B). ensureWorkspaceForUser is the product's one workspace-creation
 * function; before the guard, page renders (the app layout, the onboarding
 * page and its actions, requireWorkspaceContext, the Gmail callback) called
 * it on miss. That auto-create is what spawned phantom workspaces at
 * onboarding (two parallel requests racing the first create, the loser
 * taking a -2 slug) and what silently respawned a fresh workspace after a
 * person deleted their last one, making the deletable state unreachable for
 * a sole owner. After the fix exactly one production edge may import the
 * creation function: the /start create-or-join action, whose screen is the
 * designed state a person with no workspace sees. The scan mirrors the
 * landmark-structure guard's shape: any new importer fails here and must
 * argue its way onto the allowed list, not around the test.
 */

const SRC = join(fileURLToPath(import.meta.url), '../..');

/** Files allowed to import the creation function, and why. */
const ALLOWED = [
  'auth/workspace.ts', // the request-scoped cache() wrapper re-export
  'app/start/actions.ts', // the create-or-join edge: the one creation act
  'core/setup/service.ts', // the definition itself
  'db/seed/seedWorkspace.ts', // the demo-workspace seed, not a product path
];

function listTsFiles(dir: string): string[] {
  const entries = readdirSync(dir, { withFileTypes: true });
  return entries.flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      return listTsFiles(full);
    }
    return (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) &&
      !entry.name.endsWith('.test.ts') &&
      !entry.name.endsWith('.test.tsx')
      ? [full]
      : [];
  });
}

describe('the workspace-creation edge has exactly one product caller (S-3)', () => {
  it('only the allowed files import ensureWorkspaceForUser', () => {
    const offenders = listTsFiles(SRC)
      .map((file) => ({
        file,
        relative: file.slice(SRC.length + 1),
        text: readFileSync(file, 'utf8'),
      }))
      .filter(({ relative, text }) => {
        if (ALLOWED.some((allowed) => relative === allowed)) return false;
        // An import of the creation function, by either of its two names
        // (the core function or the cache() wrapper), from any other file.
        return /import\s*\{[^}]*ensureWorkspaceForUser/.test(text);
      });

    expect(
      offenders.map(({ relative }) => relative),
      'a file outside the create-or-join edge imports ensureWorkspaceForUser; page renders must resolve a workspace and route a person with none to /start, never create one (the phantom-workspace fix)',
    ).toEqual([]);
  });
});
