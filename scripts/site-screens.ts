/**
 * Builds the live product screens the home page embeds. Run by hand
 * (`pnpm site:screens`) when a prototype in design/prototypes/ changes.
 *
 * Each prototype file holds many saved states of the real app as
 * <template data-state="…"> blocks, plus the app's own style sheets. This
 * script lifts one state out of a file and writes it as a small standalone
 * page under public/site/ui/, so the home page can show the real interface
 * (real markup, real styles, sharp at any size) in an inert frame instead
 * of a screenshot. The fonts the prototypes carry inline are swapped for
 * one shared fonts.css that points at copies of design/system/fonts.
 */
import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(repoRoot, 'public/site/ui');

interface ScreenSource {
  file: string;
  state: string;
  out: string;
  /** Wording swaps, each `[from, to]`, applied once to the state's markup. */
  edits?: readonly (readonly [string, string])[];
}

/**
 * The hero shows the same conversation as inbox.html with shorter wording,
 * so Ami's draft and its Approve and send button sit inside the first
 * window instead of below it. Same facts, fewer lines.
 */
const HERO_EDITS = [
  [
    '<p class="pg-msg-body">Hi, I just looked at our card statement and Bird Seed charged us twice on November 3rd. Same amount both times. Can you check and refund one of them? Thanks!</p>',
    '<p class="pg-msg-body">Hi, Bird Seed charged us twice on November 3rd. Can you refund one of them? Thanks!</p>',
  ],
  [
    'Two charges of $58.00 on Nov 3. The second is a retry of a payment that had already succeeded.',
    'Two charges of $58.00 on Nov 3. The second is a retry.',
  ],
  [
    'Refund policy page: duplicate charges are refunded in full, no approval needed under $200.',
    'Duplicate charges are refunded in full under $200.',
  ],
  ['No earlier billing problems. Customer since March 2025.', 'No earlier billing problems.'],
  [
    "A payment retry on November 3rd charged your card a second time even though the first had gone through. I've refunded the duplicate $58.00, and it should reach your card in 3 to 5 business days. Nothing else on your account has changed.",
    "A payment retry charged your card twice on November 3rd. I've refunded the duplicate $58.00, and it should reach your card in 3 to 5 business days.",
  ],
] as const;

/** prototype file, the state inside it, and the page it becomes. */
const SCREENS: readonly ScreenSource[] = [
  { file: 'answer.html', state: 'inbox-draft', out: 'inbox-hero.html', edits: HERO_EDITS },
  { file: 'answer.html', state: 'inbox-draft', out: 'inbox.html' },
  { file: 'flock.html', state: 'flock', out: 'flock.html' },
  // The changelog's pictures.
  { file: 'flock.html', state: 'return-flight', out: 'return-flight.html' },
  { file: 'connect.html', state: 'connector-manage-notion', out: 'connector-notion.html' },
  { file: 'customer.html', state: 'chat-widget-conversation', out: 'chat-widget.html' },
  { file: 'handoff.html', state: 'handoff', out: 'handoff.html' },
];

const FONT_FACES: readonly { family: string; weight: string; file: string }[] = [
  { family: 'Bricolage Grotesque', weight: '200 800', file: 'Bricolage-Grotesque-200-800.woff2' },
  { family: 'Inter', weight: '400', file: 'Inter-400.woff2' },
  { family: 'Inter', weight: '500', file: 'Inter-500.woff2' },
  { family: 'Inter', weight: '600', file: 'Inter-600.woff2' },
  { family: 'JetBrains Mono', weight: '400', file: 'JetBrains-Mono-400.woff2' },
  { family: 'JetBrains Mono', weight: '500', file: 'JetBrains-Mono-500.woff2' },
];

function attr(tag: string, name: string): string {
  const match = new RegExp(`${name}="([^"]*)"`).exec(tag);
  return match?.[1] ?? '';
}

async function buildScreen(screen: ScreenSource): Promise<number> {
  const source = await readFile(path.join(repoRoot, 'design/prototypes', screen.file), 'utf8');
  const sheets = [...source.matchAll(/<style data-live-sheet="\d+">([\s\S]*?)<\/style>/g)]
    .map((match) => match[1] ?? '')
    .join('\n')
    .split('\n')
    .filter((line) => !line.startsWith('@font-face'))
    .join('\n');
  const open = new RegExp(`<template data-state="${screen.state}"[^>]*>`).exec(source);
  if (!open) throw new Error(`${screen.file} has no state "${screen.state}"`);
  const start = open.index + open[0].length;
  let body = source.slice(start, source.indexOf('</template>', start)).trim();
  for (const [from, to] of screen.edits ?? []) {
    if (!body.includes(from)) throw new Error(`${screen.out}: nothing to edit for "${from}"`);
    body = body.replace(from, to);
  }
  const label = attr(open[0], 'data-label').split(':').slice(1).join(':').trim();
  const page = `<!doctype html>
<html lang="en" class="${attr(open[0], 'data-html-class')}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Pigeon: ${label}</title>
<link rel="stylesheet" href="fonts.css">
<style>
${sheets}
/* A picture of the app, not the app: nothing scrolls, moves or takes focus. */
html, body { overflow: hidden; }
.pg-skip { display: none; }
</style>
</head>
<body class="${attr(open[0], 'data-body-class')}">
${body}
</body>
</html>
`;
  await writeFile(path.join(outDir, screen.out), page);
  return page.length;
}

async function main(): Promise<void> {
  await mkdir(path.join(outDir, 'fonts'), { recursive: true });
  const fontDir = path.join(repoRoot, 'design/system/fonts');
  const available = new Set(await readdir(fontDir));
  for (const face of FONT_FACES) {
    if (!available.has(face.file)) throw new Error(`design/system/fonts lacks ${face.file}`);
    await copyFile(path.join(fontDir, face.file), path.join(outDir, 'fonts', face.file));
  }
  await writeFile(
    path.join(outDir, 'fonts.css'),
    FONT_FACES.map(
      (face) =>
        `@font-face { font-family: "${face.family}"; font-style: normal; font-weight: ${face.weight}; font-display: swap; src: url("fonts/${face.file}") format("woff2"); }`,
    ).join('\n') + '\n',
  );
  for (const screen of SCREENS) {
    const size = await buildScreen(screen);
    console.log(`Wrote public/site/ui/${screen.out} (${Math.round(size / 1024)} KB)`);
  }
}

await main();
