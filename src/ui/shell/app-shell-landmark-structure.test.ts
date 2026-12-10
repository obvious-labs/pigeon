import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * One main landmark per page. The signed-in app shell renders the route
 * group's single `<main>` (AppShell's `.shell-main`; the phone bar's banner
 * role is pinned separately in phone-landmark-structure.test.tsx). The Dec
 * 10 production retest found /flocks rendering its own `<main>` inside the
 * shell's — two nested main landmarks for screen-reader users. /feedback
 * carried the same defect, so the guard scans every file under (app):
 * any page or component in the group that renders its own `<main>` fails
 * here. The (site), (auth) and onboarding groups render no shell, so their
 * own mains are correct and outside this scan.
 */

function listTsxFiles(dir: string): string[] {
  const entries = readdirSync(dir, { withFileTypes: true });
  return entries.flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      return listTsxFiles(full);
    }
    return entry.name.endsWith('.tsx') && !entry.name.endsWith('.test.tsx') ? [full] : [];
  });
}

describe("the app shell owns the route group's one main landmark", () => {
  it("renders no <main> inside the (app) group — the shell's is the only one", () => {
    const appDir = join(fileURLToPath(import.meta.url), '../../../app/(app)');
    const offenders = listTsxFiles(appDir)
      .map((file) => ({ file, text: readFileSync(file, 'utf8') }))
      .filter(({ text }) => /<main[\s>]/.test(text));

    expect(
      offenders.map(({ file }) => file),
      "a page inside the (app) shell renders its own <main>; the shell already provides the group's one main landmark",
    ).toEqual([]);
  });
});
