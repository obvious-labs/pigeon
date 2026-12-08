// Regression test for the reference-story generator (ds.mjs): every
// Reference/Screens story must render the prototype state it is named for,
// and no story frame may carry capture artifacts. Fails against the output
// of the pre-fix generator, which baked the capture-time state, the
// live-states switcher nav, and Radix dialog plumbing into every frame.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const STORIES_DIR = process.env.REFERENCE_STORIES_DIR ?? 'design/system/stories/reference';

// Capture plumbing the prototype pages should never contribute to a frame.
const ARTIFACTS = [
  'live-states', // authoring switcher nav ("Saved from the live app…")
  'data-radix-focus-guard', // Radix dialog focus guards
  'data-aria-hidden', // Radix aria bookkeeping on overlays
  '<template', // state-switcher templates and runtime page stores
];

// Screens named by the acceptance criteria: each must render its own state,
// alone, at both widths. Other screens keep a lighter check because some
// states legitimately sit over a backdrop page (dialog screens) or come in
// one width only (phone-only or desktop-only prototypes).
const ACCEPTANCE_SCREENS = [
  'site-home', 'site-changelog', 'site-privacy', 'site-terms', 'site-not-found',
  'account-menu', 'pigeonhole-edit', 'pigeonhole-settings', 'rename-workspace', 'ami',
];
// tune.html saves no phone state for account-menu (desktop only), so its
// story cannot have a 390 frame without inventing a state the prototypes
// do not show. Reported to the build owner rather than synthesized.
const NO_PHONE_STATE = ['account-menu'];

function listStoryFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...listStoryFiles(p));
    else if (name.endsWith('.reference.stories.js')) out.push(p);
  }
  return out;
}

// FRAMES is emitted as a single line of JSON; read it back out of the file.
function readFrames(file: string): Array<{ doc: string; vw?: number }> {
  const src = readFileSync(file, 'utf8');
  const line = src.split('\n').find((l) => l.startsWith('const FRAMES = ['));
  expect(line, `${file} must embed its FRAMES`).toBeTruthy();
  return JSON.parse(line!.slice('const FRAMES = '.length).replace(/;\s*$/, ''));
}

const storyFiles = listStoryFiles(STORIES_DIR);

describe('generated reference stories', () => {
  it('found the generated story files', () => {
    expect(storyFiles.length).toBeGreaterThan(0);
  });

  it('never carries capture artifacts in a frame document', () => {
    for (const file of storyFiles) {
      const frames = readFrames(file);
      for (const [i, frame] of frames.entries()) {
        for (const artifact of ARTIFACTS) {
          expect(frame.doc, `${relative(STORIES_DIR, file)} frame ${i} contains ${artifact}`).not.toContain(artifact);
        }
        // The only script a frame may carry is the skill's own focus-ring
        // simulator (docs marked data-ds-focus); a prototype runtime script
        // here re-selects the capture-time state when the iframe loads.
        for (const script of frame.doc.match(/<script[\s\S]*?<\/script>/g) ?? []) {
          expect(
            script,
            `${relative(STORIES_DIR, file)} frame ${i} embeds a non-focus script`,
          ).toMatch(':focus');
          expect(frame.doc, `${relative(STORIES_DIR, file)} frame ${i} has a script outside a focus capture`).toContain('data-ds-focus');
        }
      }
    }
  });

  it('renders the named screen state in every screen story frame', () => {
    const screens = storyFiles.filter((f) => /[/\\]screens[/\\]/.test(f));
    expect(screens.length).toBeGreaterThan(0);
    // A frame's expected markers come from the prototype template of the
    // anchor its story export pins — not from the file name. Most anchors
    // carry only their page's marker (e.g. every billing state marks
    // "billing"); a few dialogs carry their own. Every template carries at
    // least one marker, so a frame with none is a broken capture.
    const templateMarkers = new Map<string, Set<string>>(); // (file#anchor) -> markers
    const protoDir = 'design/prototypes';
    for (const name of readdirSync(protoDir)) {
      if (!name.endsWith('.html')) continue;
      const html = readFileSync(join(protoDir, name), 'utf8');
      for (const m of html.matchAll(/<template\b([^>]*data-state="([^"]+)"[^>]*)>([\s\S]*?)<\/template>/g)) {
        templateMarkers.set(
          `${name}#${m[2]}`,
          new Set([...(m[3] ?? '').matchAll(/data-obvious-screen="([^"]+)"/g)].map((x) => x[1] ?? '')),
        );
      }
    }
    // One story export per sample index; each export pins one anchor.
    type ExportPin = { sample: number; anchor: string };
    const exportsOf = (src: string): Map<number, ExportPin[]> => {
      const bySample = new Map<number, ExportPin[]>();
      for (const chunk of src.split('export const ').slice(1)) {
        const sample = Number(chunk.match(/args:\s*\{"sample":(\d+)\}/)?.[1] ?? 0);
        const anchor = chunk.match(/"prototype":\s*"([^"]+)"/)?.[1];
        if (anchor) {
          if (!bySample.has(sample)) bySample.set(sample, []);
          bySample.get(sample)!.push({ sample, anchor });
        }
      }
      return bySample;
    };
    for (const file of screens) {
      const screenId = file.split(/[\\/]/).pop()!.replace(/\.reference\.stories\.js$/, '').replace(/^screen-/, '');
      const strict = ACCEPTANCE_SCREENS.includes(screenId);
      const rel = relative(STORIES_DIR, file);
      const src = readFileSync(file, 'utf8');
      const bySample = exportsOf(src);
      const frames = readFrames(file);
      for (const [i, frame] of frames.entries()) {
        const pins = bySample.get(i) ?? [];
        expect(pins.length, `${rel} frame ${i} has an export pinning its anchor`).toBeGreaterThan(0);
        const expected = new Set<string>();
        for (const { anchor } of pins) {
          const marks = templateMarkers.get(anchor);
          expect(marks, `${rel} frame ${i}: ${anchor} has a prototype template`).toBeTruthy();
          for (const m of marks!) expected.add(m);
        }
        const present = [...frame.doc.matchAll(/data-obvious-screen="([^"]+)"/g)].map((m) => m[1] ?? '');
        expect(
          present.some((m) => expected.has(m)),
          `${rel} frame ${i} renders its state (${[...expected].join('/')}); got markers: ${present.join(', ') || 'none'}`,
        ).toBe(true);
        if (strict) {
          const others = present.filter((m) => !expected.has(m));
          expect(others, `${rel} frame ${i} renders sibling states: ${[...new Set(others)].join(', ')}`).toEqual([]);
        }
      }
    }
  });

  it('renders the acceptance screens at both 1440 and 390, every screen at one', () => {
    const screens = storyFiles.filter((f) => /[/\\]screens[/\\]/.test(f));
    expect(screens.length).toBeGreaterThan(0);
    for (const file of screens) {
      const screenId = file.split(/[\\/]/).pop()!.replace(/\.reference\.stories\.js$/, '').replace(/^screen-/, '');
      const rel = relative(STORIES_DIR, file);
      const widths = readFrames(file).map((f) => f.vw);
      expect(widths.length, `${rel} must have at least one frame`).toBeGreaterThan(0);
      if (ACCEPTANCE_SCREENS.includes(screenId)) {
        expect(widths, `${rel} must have a desktop frame`).toContain(1440);
        if (!NO_PHONE_STATE.includes(screenId)) {
          expect(widths.some((w) => (w ?? 1440) < 768), `${rel} must have a phone frame`).toBe(true);
        }
      }
    }
  });

  it('pins every live-states nav anchor exactly once, with none orphaned (todo_0BwqaKAl)', () => {
    // The prototypes' live-states navs are the source of truth: every link
    // they offer must be pinned by exactly one generated story export.
    const protoDir = 'design/prototypes';
    const nav = new Map<string, string>(); // (file#anchor) -> offering file
    for (const name of readdirSync(protoDir)) {
      if (!name.endsWith('.html')) continue;
      const html = readFileSync(join(protoDir, name), 'utf8');
      const m = html.match(/<nav id="live-states"[^>]*>([\s\S]*?)<\/nav>/);
      expect(m, `${name} has a live-states nav`).toBeTruthy();
      const body = m?.[1] ?? '';
      for (const anchor of [...body.matchAll(/href="#([^"]+)"/g)].map((x) => x[1])) {
        nav.set(`${name}#${anchor}`, name);
      }
    }
    expect(nav.size).toBeGreaterThan(0);

    const pinned = new Map<string, string>(); // (file#anchor) -> story export
    for (const file of storyFiles.filter((f) => /[/\\]screens[/\\]/.test(f))) {
      const src = readFileSync(file, 'utf8');
      const rel = relative(STORIES_DIR, file);
      for (const chunk of src.split('export const ').slice(1)) {
        const name = chunk.slice(0, chunk.indexOf('=')).trim();
        const hit = chunk.match(/"prototype":"([^"]+)"/);
        expect(hit, `${rel} export ${name} pins a prototype anchor in its design parameter`).toBeTruthy();
        const key = hit?.[1] ?? '';
        expect(pinned.has(key), `${rel} export ${name} re-pins ${key}, already pinned by ${pinned.get(key)}`).toBe(false);
        pinned.set(key, `${rel}#${name}`);
      }
    }

    const missing = [...nav.keys()].filter((k) => !pinned.has(k));
    const orphaned = [...pinned.keys()].filter((k) => !nav.has(k));
    expect(missing, `anchors with no story: ${missing.join(', ')}`).toEqual([]);
    expect(orphaned, `pinned anchors the navs do not offer: ${orphaned.join(', ')}`).toEqual([]);
    expect(pinned.size).toBe(nav.size);
  });
});
