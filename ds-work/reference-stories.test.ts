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
    for (const file of screens) {
      const screenId = file.split(/[\\/]/).pop()!.replace(/\.reference\.stories\.js$/, '').replace(/^screen-/, '');
      const strict = ACCEPTANCE_SCREENS.includes(screenId);
      const rel = relative(STORIES_DIR, file);
      const frames = readFrames(file);
      for (const [i, frame] of frames.entries()) {
        // The frame must show THIS screen. For the acceptance screens no
        // sibling state's marker may appear either: the pre-fix generator
        // kept whatever state was active at capture time, dragging other
        // pages in with it. Dialog states outside that list legitimately
        // keep their backdrop page's marker.
        expect(frame.doc, `${rel} frame ${i} must render its own state (${screenId})`).toContain(`data-obvious-screen="${screenId}"`);
        if (strict) {
          const others = [...frame.doc.matchAll(/data-obvious-screen="([^"]+)"/g)].map((m) => m[1]).filter((id) => id !== screenId);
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
});
