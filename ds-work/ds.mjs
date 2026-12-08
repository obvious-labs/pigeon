#!/usr/bin/env node
// Turns HTML prototypes into the evidence for a design system, then into a live
// pattern library and Storybook reference stories. Four commands:
//
//   node ds.mjs capture <prototypes-dir> <work-dir> [--root selector] [--phone] [--states states.json]
//   node ds.mjs candidates <work-dir>
//   node ds.mjs extract <prototypes-dir> <work-dir> <patterns.json> [--check]
//   node ds.mjs build   <work-dir> <out-dir> <patterns.json> [--storybook <dir>] [--renderer react|html] [--prefix Patterns]
//   node ds.mjs compare <storybook-url> <work-dir> [--prefix Patterns] [--threshold 0.02]
//   node ds.mjs library <prototypes-dir> <work-dir> <system-dir> [--folder "Design system"] [--no-screens] [--storybook-url <hosted url>]
//   node ds.mjs publish <work-dir> [--dry-run] [--budget 200]
//   node ds.mjs version
//
// capture  loads every state of every prototype in a headless browser and writes
//          states.json, tokens.json, usage.json, inventory.json, fonts.css,
//          css/<file>.css (each prototype's own CSS), assets/ and screenshots/ into <work-dir>.
// candidates  ranks the class blocks as likely components, patterns and layouts and
//          writes CANDIDATES.md and patterns.draft.json to start patterns.json from.
// extract  cuts each sample named in patterns.json out of its state, live, with
//          its size, its ancestors' classes and its exact text.
// build    writes patterns.html (every pattern rendered live, in every state) and
//          PATTERNS.md (the same as text) into <out-dir>, plus patterns/<file>.css.
//          With --storybook, also one reference story file per pattern and
//          STORYBOOK.md, the stories each real component must have.
// compare  screenshots the stories under --prefix in a running Storybook, checks each
//          against its prototype sample for look (pixels) and words (exact text),
//          and writes compare/REPORT.md. Exits 1 unless every story matches.
// library  gathers the guide, prototypes, pattern pictures, brand assets, screens and
//          checks into <work-dir>/library/ with library.json, ready to file.
// publish  files library.json into the Obvious project library (needs the Obvious
//          sandbox SDK). Safe to rerun: it updates what changed and skips the rest.
//
// Copy this file to your work folder as ds.mjs (it is ES module code), and install
// Playwright there: `npm i playwright-core`. It finds a Chromium on its own (CHROME_PATH,
// Playwright's download, agent-browser's Chrome, the system); if none is found, run
// `npx playwright install chromium`.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL, fileURLToPath } from 'node:url';

// Bump on every change. SKILL.md has agents check it after copying the script, so a stale copy is caught.
const VERSION = '2026.12.07';
const DESKTOP = { width: 1440, height: 1000 };
const PHONE = { width: 390, height: 844 };

// Chromium: CHROME_PATH, else Playwright's own download, else a Chrome already on
// the machine (agent-browser's Chrome for Testing, a Playwright cache, the system).
function findChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const home = process.env.HOME || '';
  const roots = [path.join(home, '.agent-browser'), path.join(home, '.cache', 'ms-playwright'), path.join(home, 'Library', 'Caches', 'ms-playwright'), '/root/.cache/ms-playwright', '/root/.agent-browser', '/ms-playwright'];
  const names = new Set(['chrome', 'chrome-headless-shell', 'chromium', 'Google Chrome for Testing']);
  const walk = (d, depth) => { if (depth > 6) return null; let list; try { list = fs.readdirSync(d, { withFileTypes: true }); } catch { return null; }
    for (const e of list) { const p = path.join(d, e.name); if (e.isFile() && names.has(e.name)) return p; }
    for (const e of list) if (e.isDirectory()) { const hit = walk(path.join(d, e.name), depth + 1); if (hit) return hit; }
    return null; };
  for (const r of roots) { const hit = walk(r, 0); if (hit) return hit; }
  for (const d of (process.env.PATH || '').split(path.delimiter)) for (const n of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'chrome'])
    if (d && fs.existsSync(path.join(d, n))) return path.join(d, n);
  for (const p of ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']) if (fs.existsSync(p)) return p;
  return null;
}
async function browser() {
  let pw;
  try { pw = await import('playwright'); } catch {
    try { pw = await import('playwright-core'); } catch { throw new Error('Install Playwright next to this script: npm i playwright-core'); }
  }
  const chromium = pw.chromium || pw.default.chromium;
  try { return await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}); } catch (e) {
    const exe = findChrome();
    if (!exe) throw new Error('No Chromium found. Set CHROME_PATH, or run: npx playwright install chromium');
    console.error(`Using Chromium at ${exe}`);
    return chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
  }
}

const htmlFiles = (dir) => fs.readdirSync(dir).filter((f) => /\.html?$/i.test(f)).sort();
const fileUrl = (dir, f, hash = '') => pathToFileURL(path.resolve(dir, f)).href + (hash ? '#' + hash : '');
const write = (p, data) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, typeof data === 'string' || Buffer.isBuffer(data) ? data : JSON.stringify(data, null, 1)); };
// Fail loudly if a written asset isn't what its extension says (a regression once wrote JSON).
function checkBytes(file) {
  const b = fs.readFileSync(file), ext = path.extname(file).slice(1).toLowerCase(), head = b.subarray(0, 16).toString('latin1');
  const ok = { jpg: () => b[0] === 0xff && b[1] === 0xd8, jpeg: () => b[0] === 0xff && b[1] === 0xd8, png: () => head.startsWith('\x89PNG'), gif: () => head.startsWith('GIF8'),
    webp: () => head.startsWith('RIFF') && head.slice(8, 12) === 'WEBP', svg: () => /^\s*(<\?xml|<svg|<!--)/.test(b.subarray(0, 200).toString('utf8')),
    woff2: () => head.startsWith('wOF2'), woff: () => head.startsWith('wOFF'), ttf: () => b.readUInt32BE(0) === 0x00010000 || head.startsWith('true'), otf: () => head.startsWith('OTTO'), ico: () => b.readUInt32LE(0) === 0x00010000 }[ext];
  if (ok && !ok()) throw new Error(`${file} is not a valid .${ext} file (starts with ${JSON.stringify(head.slice(0, 12))}). The asset writer is broken.`);
}
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Story export names: the sample's "story", else the caption's first clause in
// PascalCase (at most 5 words), made unique within its pattern.
function storyExport(smp, taken) {
  let base = smp.story || smp.caption.split(/[:,;(]/)[0].replace(/["'’]/g, '').split(/[^A-Za-z0-9]+/).filter(Boolean).slice(0, 5)
    .map((w) => w[0].toUpperCase() + w.slice(1)).join('') || 'Default';
  if (/^[0-9]/.test(base)) base = 'S' + base;
  let name = base, i = 2;
  while (taken.some((o) => o.story === name)) name = base + i++;
  return name;
}
// Storybook's own id rules: storyNameFromExport (start case), then sanitize.
const startCase = (s) => s.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z])([A-Z][a-z])/g, '$1 $2').replace(/([A-Za-z])([0-9])/g, '$1 $2').replace(/[_-]+/g, ' ').trim();
const sanitize = (s) => s.toLowerCase().replace(/[ ’–—―′¿'`~!@#$%^&*()_|+\-=?;:'",.<>{}[\]\\/]/gi, '-').replace(/-+/g, '-').replace(/^-+/, '').replace(/-+$/, '');
// Each prototype file keeps its own CSS: files can disagree (one sets body to system-ui), so merging them breaks samples.
const cssName = (file) => file.replace(/\.html?$/i, '').replace(/[^\w.-]+/g, '-') + '.css';
// patterns.json is flat: { title, root, intro, notInScope, excluded, storybookCss, patterns }. Check it all up front,
// so a mistake is one clear list instead of a crash deep in build.
const TOP_KEYS = ['title', 'root', 'intro', 'notInScope', 'excluded', 'screensExcluded', 'storybookCss', 'storybookPrefix', 'storybookRenderer', 'draft', 'patterns'];
const SAMPLE_KEYS = ['file', 'state', 'selector', 'nth', 'caption', 'story', 'props', 'focus'];
const PATTERN_KEYS = ['id', 'group', 'kind', 'name', 'type', 'use', 'rules', 'do', 'dont', 'a11y', 'parts', 'props', 'samples'];
// The layers, lowest first. A thing is built only from its own layer or lower ones.
const LAYERS = { component: 1, pattern: 2, layout: 3, screen: 4 };
// Storybook titles follow the layers, the way mature systems arrange them: Foundations, then
// Components (flat), Patterns (by product area), Layouts (flat: the app shell, page skeletons)
// and Screens (every prototype screen, whole, inside its layout). Reference stories mirror them.
const KIND_ROOT = { component: 'Components', pattern: 'Patterns', layout: 'Layouts', screen: 'Screens' };
const sbTitle = (p, reference) => { const k = LAYERS[p.kind] ? p.kind : 'pattern';
  return `${reference ? 'Reference/' : ''}${KIND_ROOT[k]}/${k === 'pattern' || k === 'screen' ? p.group + '/' : ''}${p.name}`; };
const navGroupOf = (p) => p.kind === 'component' ? 'Components' : p.kind === 'layout' ? 'Layouts' : p.kind === 'screen' ? `Screens: ${p.group}` : p.group;
// Reference guidance (references/ in the skill): component guidance, principles, writing, governance.
// Found next to the skill's scripts/, next to a copied ds.mjs, or under DS_SKILL_DIR.
const REF_DIR = (() => { const here = path.dirname(fileURLToPath(import.meta.url));
  for (const d of [process.env.DS_SKILL_DIR && path.join(process.env.DS_SKILL_DIR, 'references'), path.join(here, '..', 'references'), path.join(here, 'references')])
    if (d && fs.existsSync(path.join(d, 'guidance.json'))) return d; return null; })();
const GUIDE = (() => { try { return REF_DIR ? JSON.parse(fs.readFileSync(path.join(REF_DIR, 'guidance.json'), 'utf8')).types : {}; } catch { return {}; } })();
const refText = (name) => REF_DIR && fs.existsSync(path.join(REF_DIR, name)) ? fs.readFileSync(path.join(REF_DIR, name), 'utf8') : '';
const guessType = (id, name) => {
  // The name counts three times the class; a tie goes to the more specific type (fewer match words).
  const words = [...`${name}`.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).map((w) => [w, 3]), ...`${id}`.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).map((w) => [w, 1])];
  let best = null, score = 0, spec = Infinity;
  for (const [k, g] of Object.entries(GUIDE)) { const ms = g.match || []; let sc = 0;
    for (const m of ms) sc += Math.max(0, ...words.map(([w, wt]) => (w === m ? 2 : m.length > 3 && w.startsWith(m) ? 1 : 0) * wt));
    if (sc > score || (sc === score && sc > 0 && ms.length < spec)) { score = sc; best = k; spec = ms.length; } }
  return best; };
// A thing's docs: its own words first. Where patterns.json gives no do and don't, they, the keyboard
// model and the roles come from the reference guidance for its type, marked as a draft to confirm.
const docsFor = (p) => { const g = p.type && GUIDE[p.type]; const own = (k) => Array.isArray(p[k]) && p[k].length > 0;
  const dos = own('do') ? p.do : g?.do || [], donts = own('dont') ? p.dont : g?.dont || [];
  const parts = [p.use || '', p.rules ? `**Rules.** ${p.rules}` : '', g?.avoid ? `**When to use something else.** ${g.avoid}` : '',
    dos.length ? `**Do**\n\n${dos.map((x) => `- ${x}`).join('\n')}` : '', donts.length ? `**Don't**\n\n${donts.map((x) => `- ${x}`).join('\n')}` : '',
    p.a11y ? `**Accessibility.** ${p.a11y}` : '', g?.keyboard ? `**Keyboard.** ${g.keyboard}` : '', g?.aria ? `**Roles and names.** ${g.aria}` : '',
    g && !(own('do') && own('dont')) ? `*Draft guidance: "When to use something else", Do, Don't, Keyboard and Roles are general guidance for a ${p.type.replace(/-/g, ' ')} (see Foundations, Sources), not yet confirmed for this product. The build owner confirms them, or writes this product's own "do" and "dont" in patterns.json.*` : ''];
  return parts.filter(Boolean).join('\n\n'); };
const pascalOf = (t) => String(t || '').split(/[^A-Za-z0-9]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join('');
// Story names say what a sample shows (Selected, Error, Empty, Phone). A name copied from the
// state or file it was cut from ("Inbox", "Billing", "ConnectorManageGmail") tells a builder
// nothing and hides that two stories show the same state. Screens are the exception: a screen
// story is named for its state.
const placeNames = (smp) => { const stem = String(smp.file || '').replace(/\.html?$/i, ''); const st = String(smp.state || '');
  return new Set([st, st.replace(new RegExp('^' + stem + '-'), ''), stem, st.replace(/-phone$/, ''), st.replace(new RegExp('^' + stem + '-'), '').replace(/-phone$/, '')].map(pascalOf).filter((x) => x && !['Default', 'Phone'].includes(x))); };
// Every screen the prototypes draw, by its data-screens id (else its state), per file.
const isPhone = (s) => !!(s.width && s.width < 768);
const screenKey = (s) => `${s.file}|${s.screen || s.state}|${isPhone(s) ? 'phone' : 'desktop'}`;
// One entry per screen and width: a screen drawn at desktop and at 390 px needs both.
const screensOf = (states) => [...new Map([...states].reverse().map((s) => [screenKey(s), { file: s.file, screen: s.screen || s.state, state: s.state, phone: isPhone(s) }])).values()].reverse();
function screenGaps(cfg, states) {
  const covered = new Set();
  for (const p of cfg.patterns || []) if (p.kind === 'screen') for (const smp of p.samples || []) {
    const s = states.find((x) => x.file === smp.file && x.state === smp.state); if (s) covered.add(screenKey(s)); }
  const out = new Set((cfg.screensExcluded || []).map(blockName));
  return screensOf(states).filter((x) => !covered.has(screenKey({ ...x, width: x.phone ? 390 : 0 })) && !out.has(x.screen));
}
const blockName = (x) => (typeof x === 'string' ? x : x?.block || '').split(/[:\s(]/)[0].replace(/^\./, '');
// One control per job at every width: a phone-only thing and a desktop-only thing that do the same job
// (the account menu and the phone's Menu sheet, a search box and the phone's Find sheet) should be one
// thing with a desktop story and a phone story, so the build makes one component that adapts.
const SPLIT_TYPES = { menu: 'menu', sheet: 'menu', dialog: 'menu', navigation: 'navigation', search: 'search', 'text-input': 'search' };
function widthSplits(patterns) {
  const width = (p) => { const v = (p.out || []).map((o) => o.vw < 768); return !v.length ? '' : v.every(Boolean) ? 'phone' : v.some(Boolean) ? 'both' : 'desktop'; };
  const job = (p) => SPLIT_TYPES[p.type] && (p.type !== 'text-input' || /search|find/i.test(`${p.id} ${p.name}`)) ? SPLIT_TYPES[p.type] : '';
  const words = (p) => new Set(`${p.id} ${p.name}`.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 2 && !['phone', 'mobile', 'desktop', 'sheet', 'menu', 'the', 'and', 'bottom', 'top'].includes(w) && !/^[a-z]{2,3}$/.test(w)));
  const things = patterns.filter((p) => (p.kind === 'component' || p.kind === 'pattern' || !p.kind) && job(p));
  const out = [];
  for (const a of things) for (const b of things) {
    if (width(a) !== 'phone' || width(b) !== 'desktop' || job(a) !== job(b)) continue;
    const wa = words(a), shared = [...words(b)].filter((w) => wa.has(w));
    if (shared.length || (a.type === b.type && job(a) !== 'navigation')) out.push(`Across widths: "${a.name}" is drawn only on the phone and "${b.name}" only on the desktop, and both are a ${job(a)}. If they do the same job, make them one thing with a desktop story and a phone story (same items, same order), so the build makes one component that adapts. If they really differ, say why in "use".`);
  }
  return out;
}

function checkConfig(cfg, file) {
  const errs = [], warn = [];
  if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) errs.push('the file must hold one JSON object');
  else {
    const extra = Object.keys(cfg).filter((k) => !TOP_KEYS.includes(k));
    for (const k of extra) {
      const inner = cfg[k] && typeof cfg[k] === 'object' && !Array.isArray(cfg[k]) ? Object.keys(cfg[k]).filter((x) => TOP_KEYS.includes(x)) : [];
      errs.push(inner.length ? `"${k}" wraps ${inner.map((x) => `"${x}"`).join(', ')}: the file is flat, so move them to the top level` : `unknown key "${k}" (allowed: ${TOP_KEYS.join(', ')})`);
    }
    if (!Array.isArray(cfg.patterns) || !cfg.patterns.length) errs.push('"patterns" must be a non-empty list');
    if (cfg.excluded && !Array.isArray(cfg.excluded)) errs.push('"excluded" must be a list of block names, e.g. ["site-hero: marketing page only"]');
    const ids = new Set(), stories = new Set(), titles = new Map();
    (cfg.patterns || []).forEach((pt, i) => {
      const at = `pattern ${i + 1}${pt?.name ? ` (${pt.name})` : ''}`;
      for (const k of ['id', 'name', ...(pt?.kind === 'component' || pt?.kind === 'layout' ? [] : ['group'])]) if (!pt?.[k] || typeof pt[k] !== 'string') errs.push(`${at}: needs "${k}"`);
      if (pt?.kind === 'component' && (typeof pt.a11y !== 'string' || pt.a11y.trim().length < 12)) errs.push(`${at}: a component needs "a11y": its role, accessible name, keyboard behavior and focus, in a sentence or two (rubric line 12)`);
      if (pt?.type !== undefined && Object.keys(GUIDE).length && !GUIDE[pt.type]) warn.push(`${at}: unknown "type" "${pt.type}" (known: ${Object.keys(GUIDE).join(', ')})`);
      if (pt?.kind === 'component' && !pt.type && Object.keys(GUIDE).length) warn.push(`${at}: no "type", so its docs get no drafted do, don't or keyboard model (types: ${Object.keys(GUIDE).join(', ')})`);
      for (const k of ['do', 'dont']) if (pt?.[k] !== undefined && (!Array.isArray(pt[k]) || pt[k].some((x) => typeof x !== 'string'))) errs.push(`${at}: "${k}" must be a list of sentences`);
      if (pt?.id && !/^[a-z0-9][a-z0-9-]*$/.test(pt.id)) errs.push(`${at}: "id" must be lowercase letters, digits and dashes ("${pt.id}")`);
      if (pt?.id && ids.has(pt.id)) errs.push(`${at}: id "${pt.id}" is used twice`); ids.add(pt?.id);
      if (pt?.name) { const t = sbTitle(pt, false).toLowerCase().replace(/[^a-z0-9/]+/g, '-'); if (titles.has(t)) errs.push(`${at}: Storybook title "${sbTitle(pt, false)}" is used twice (also ${titles.get(t)}). Storybook refuses two files with one title: rename one`); titles.set(t, pt.id); }
      for (const k of Object.keys(pt || {})) if (!PATTERN_KEYS.includes(k)) warn.push(`${at}: ignoring unknown key "${k}" (allowed: ${PATTERN_KEYS.join(', ')})`);
      if (pt?.kind && !LAYERS[pt.kind]) errs.push(`${at}: "kind" must be component, pattern, layout or screen ("${pt.kind}")`);
      if (pt && !pt.kind) warn.push(`${at}: no "kind"; treated as a pattern`);
      if (pt?.parts !== undefined && (!Array.isArray(pt.parts) || pt.parts.some((x) => typeof x !== 'string'))) errs.push(`${at}: "parts" must be a list of pattern ids, like ["button", "chip"]`);
      const propsOk = pt?.props === undefined || (pt.props && typeof pt.props === 'object' && !Array.isArray(pt.props) && Object.values(pt.props).every((v) => typeof v === 'string' || (Array.isArray(v) && v.every((x) => typeof x === 'string'))));
      if (!propsOk) errs.push(`${at}: "props" must map each prop to its values, like {"tone": ["neutral", "warning"], "selected": "boolean"}`);
      if (!Array.isArray(pt?.samples) || !pt.samples.length) { errs.push(`${at}: needs a non-empty "samples" list`); return; }
      pt.samples.forEach((smp, j) => {
        const sat = `${pt.id || at} sample ${j + 1}`;
        for (const k of ['file', 'state', 'selector']) if (!smp?.[k]) errs.push(`${sat}: needs "${k}"`);
        if (!smp?.story && !smp?.caption) errs.push(`${sat}: needs a "story" name (or at least a "caption")`);
        for (const k of Object.keys(smp || {})) if (!SAMPLE_KEYS.includes(k)) warn.push(`${sat}: ignoring unknown key "${k}"`);
        if (smp?.story && !/^[A-Z][A-Za-z0-9]*$/.test(smp.story)) errs.push(`${sat}: "story" must be PascalCase letters and digits, like "Default" or "PhoneSheet" ("${smp.story}")`);
        if (smp?.story && pt.kind !== 'screen' && placeNames(smp).has(smp.story.replace(/[0-9]+$/, ''))) errs.push(`${sat}: story "${smp.story}" is named for the state it was cut from (${smp.state}). Name it for what it shows: Default, Selected, Error, Empty, WithDraft, Phone`);
        const key = `${pt.id}/${smp?.story}`; if (smp?.story && stories.has(key)) errs.push(`${sat}: story "${smp.story}" is used twice in ${pt.id}`); stories.add(key);
        if (smp?.props !== undefined) {
          if (!smp.props || typeof smp.props !== 'object' || Array.isArray(smp.props)) errs.push(`${sat}: "props" must be an object, like {"tone": "warning"}`);
          else for (const k of Object.keys(smp.props)) if (!pt.props || !(k in pt.props)) errs.push(`${sat}: prop "${k}" isn't in ${pt.id}'s "props"; add it there first`);
        }
      });
    });
    // Composition: every part exists, and nothing is built from a higher layer than its own.
    const byId = new Map((cfg.patterns || []).filter((x) => x?.id).map((x) => [x.id, x]));
    for (const pt of cfg.patterns || []) for (const id of Array.isArray(pt?.parts) ? pt.parts : []) {
      const q = byId.get(id);
      if (!q) errs.push(`${pt.id}: part "${id}" is not a pattern id`);
      else if (id === pt.id) errs.push(`${pt.id}: lists itself as a part`);
      else if ((LAYERS[q.kind] || 2) > (LAYERS[pt.kind] || 2)) errs.push(`${pt.id} (${pt.kind || 'pattern'}) lists ${id} (${q.kind}) as a part: a thing is built only from its own layer or lower (component, then pattern, then layout)`);
    }
    // Frames: every screen is drawn inside a layout (the app shell, the website frame), so no
    // builder invents a frame of their own. That needs at least one layout to exist.
    const kinds = (cfg.patterns || []).map((x) => x?.kind);
    if (kinds.includes('screen') && !kinds.includes('layout')) errs.push('screens exist but no layout does: add the frame every screen sits in (the app shell, the website frame) as a "layout", and list it in each screen\'s "parts"');
    for (const pt of cfg.patterns || []) if (pt?.kind === 'screen' && !(pt.parts || []).some((id) => byId.get(id)?.kind === 'layout')) errs.push(`${pt.id}: a screen lists its frame in "parts": the layout it sits in (the app shell, the website frame, the sign-in frame)`);
    const seen = new Set(), stack = new Set();
    const visit = (id, trail) => {
      if (stack.has(id)) { errs.push(`parts go round in a circle: ${[...trail, id].join(' → ')}`); return; }
      if (seen.has(id) || !byId.has(id)) return; seen.add(id); stack.add(id);
      for (const x of (byId.get(id).parts || []).filter((x) => x !== id)) visit(x, [...trail, id]);
      stack.delete(id);
    };
    for (const id of byId.keys()) visit(id, []);
  }
  for (const w of warn) console.warn(`${file}: ${w}`);
  if (errs.length) { console.error(`${file} has ${errs.length} problem${errs.length > 1 ? 's' : ''}. Nothing was written. Fix these, then run again:\n` + errs.map((e) => '- ' + e).join('\n')); process.exit(1); }
}
// What extract used, so build can tell when patterns.json changed after it.
const sampleSig = (cfg) => JSON.stringify(cfg.patterns.map((p) => [p.id, p.group, p.name, p.samples.map((x) => [x.file, x.state, x.selector, x.nth || 0, x.story])]));
const storyId = (title, exportName) => `${sanitize(title)}--${sanitize(startCase(exportName))}`;

// ---------- state discovery ----------
// A prototype is either one state (the page as it loads) or a set of states.
// Known convention: <template data-state="id" data-label="…" data-width="390">,
// shown by opening file.html#id. Anything else: pass --states states.json as
// [{"file":"a.html","state":"id","hash":"id","label":"…","width":390}].
async function discoverStates(page, dir, statesFile) {
  if (statesFile) return JSON.parse(fs.readFileSync(statesFile, 'utf8'));
  const states = [];
  for (const f of htmlFiles(dir)) {
    await page.goto(fileUrl(dir, f));
    const t = await page.evaluate(() => [...document.querySelectorAll('template[data-state]')].map((t) => ({
      state: t.dataset.state, label: t.dataset.label || t.dataset.state, width: Number(t.dataset.width) || 0, screen: (t.dataset.screens || t.dataset.state).split(/[\s,]+/)[0] })));
    if (t.length) t.forEach((s) => states.push({ file: f, hash: s.state, ...s }));
    else states.push({ file: f, state: path.basename(f, path.extname(f)), hash: '', label: f, width: 0, screen: path.basename(f, path.extname(f)) });
  }
  return states;
}

async function show(page, dir, s) {
  await page.setViewportSize(s.width && s.width < 768 ? { width: s.width, height: PHONE.height } : DESKTOP);
  await page.goto('about:blank');
  await page.goto(fileUrl(dir, s.file, s.hash));
  await page.waitForLoadState('load');
  await page.evaluate(() => document.fonts && document.fonts.ready);
  await page.waitForTimeout(150);
  // Jump entrance animations (a sheet sliding in, a dialog fading in) to their end state.
  await page.evaluate(() => { for (const a of document.getAnimations()) { try { a.finish(); } catch {} } });
  // Authoring chrome and capture plumbing are not part of any state: #live-states is the
  // prototype authoring's own switcher nav, a state saved from the live app can carry Radix
  // dialog plumbing (focus guards, and the aria-hidden Radix puts on the page behind a dialog,
  // marked by its data-aria-hidden attribute), and the template[data-state] copies of every
  // other state are inert payload. Strip them right after the state renders, so evidence,
  // screenshots and serialized samples all show the state alone.
  await page.evaluate(() => {
    for (const n of document.querySelectorAll('#live-states, [data-obvious-note], [data-radix-focus-guard]')) n.remove();
    for (const e of document.querySelectorAll('[data-aria-hidden]')) { e.removeAttribute('aria-hidden'); delete e.dataset.ariaHidden; }
    for (const t of document.querySelectorAll('template')) t.remove();
  });
}

// ---------- capture ----------
// Runs in the page. Collects tokens, computed-style usage, a class inventory,
// interactive elements, @font-face rules, stylesheet text and images.
function pageEvidence() {
  const out = { tokens: {}, usage: {}, blocks: {}, controls: [], fontFaces: [], sheets: [], images: [], counts: {} };
  const add = (k, v) => { if (!v || v === 'none' || v === 'normal' || v === 'auto') return; (out.usage[k] ||= {}); out.usage[k][v] = (out.usage[k][v] || 0) + 1; };
  for (const sh of document.styleSheets) {
    let rules; try { rules = sh.cssRules; } catch { continue; }
    const text = [];
    // Keep each top-level rule's text whole (an @media block carries its own rules);
    // walk nested rules only to find fonts and tokens.
    for (const r of rules) text.push(r.cssText);
    const walk = (list) => { for (const r of list) {
      if (r.type === 5) out.fontFaces.push(r.cssText);
      if (r.selectorText && /(^|,)\s*(:root|html)\s*(,|$)/.test(r.selectorText) && r.style)
        for (const p of r.style) if (p.startsWith('--')) out.tokens[p] = r.style.getPropertyValue(p).trim();
      if (r.cssRules) walk(r.cssRules);
    } };
    walk(rules);
    out.sheets.push(text.join('\n'));
    out.counts.darkScheme = (out.counts.darkScheme || 0) + text.filter((t) => /prefers-color-scheme:\s*dark/.test(t)).length;
  }
  const root = (window.__dsRoot && document.querySelector(window.__dsRoot)) || document.querySelector('[data-prototype-root]') || document.body;
  const els = [...root.querySelectorAll('*')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
  for (const e of els) {
    const cs = getComputedStyle(e);
    const hasText = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (hasText) { add('color', cs.color); add('font-family', cs.fontFamily); add('font-size', cs.fontSize); add('font-weight', cs.fontWeight); add('line-height', cs.lineHeight); add('letter-spacing', cs.letterSpacing); add('text-transform', cs.textTransform); }
    add('background-color', cs.backgroundColor === 'rgba(0, 0, 0, 0)' ? '' : cs.backgroundColor);
    if (cs.borderTopStyle !== 'none' && parseFloat(cs.borderTopWidth)) add('border', `${cs.borderTopWidth} ${cs.borderTopStyle} ${cs.borderTopColor}`);
    add('border-radius', cs.borderRadius === '0px' ? '' : cs.borderRadius);
    for (const k of ['paddingTop', 'paddingLeft', 'gap', 'marginTop']) add('space', cs[k] === '0px' || cs[k] === 'normal' ? '' : cs[k]);
    add('box-shadow', cs.boxShadow);
    if (/gradient/.test(cs.backgroundImage)) add('gradient', cs.backgroundImage.slice(0, 120));
    add('transition', cs.transitionDuration === '0s' ? '' : `${cs.transitionDuration} ${cs.transitionTimingFunction}`);
    const rect = e.getBoundingClientRect();
    if (e.classList.length) {
      const block = [...e.classList][0].split('__')[0];
      const b = (out.blocks[block] ||= { n: 0, w: 0, h: 0, desc: 0, tags: {}, mods: {}, text: '' });
      b.n++; b.w += rect.width; b.h += rect.height; b.desc += e.querySelectorAll('*').length; b.tags[e.tagName.toLowerCase()] = 1;
      [...e.classList].slice(1).forEach((c) => { b.mods[c] = 1; });
      if (!b.text) b.text = (e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 80);
    }
    const role = e.getAttribute('role');
    if (/^(button|a|input|select|textarea|summary)$/i.test(e.tagName) || /^(button|switch|checkbox|radio|tab|dialog|menu|menuitem|link)$/.test(role || '')) {
      out.controls.push({ tag: e.tagName.toLowerCase(), role: role || '', cls: e.getAttribute('class') || '', text: (e.innerText || e.value || e.getAttribute('aria-label') || '').trim().slice(0, 40),
        h: Math.round(rect.height), bg: cs.backgroundColor, fg: cs.color, radius: cs.borderRadius, border: cs.borderTopStyle === 'none' ? '' : `${cs.borderTopWidth} ${cs.borderTopStyle} ${cs.borderTopColor}` });
    }
  }
  // Each image with its context, so it can be named without opening it: its own label,
  // the classes of the element it sits in, and the short text next to it.
  const ctx = (el) => {
    const label = el.getAttribute('aria-label') || el.getAttribute('alt') || el.getAttribute('title') || el.querySelector?.('title')?.textContent || '';
    let parent = '', near = '';
    for (let a = el.parentElement, i = 0; a && a !== document.body && i < 4; a = a.parentElement, i++) {
      if (!parent && a.getAttribute('class')) parent = a.getAttribute('class');
      const t = (a.innerText || '').trim().replace(/\s+/g, ' ');
      if (!near && t && t.length <= 40) near = t;
      if (!near && a.getAttribute('aria-label')) near = a.getAttribute('aria-label');
      if (parent && near) break;
    }
    return { label: label.trim(), parent, near };
  };
  for (const img of root.querySelectorAll('img')) out.images.push({ src: img.currentSrc || img.src, w: img.naturalWidth, h: img.naturalHeight, ...ctx(img) });
  for (const svg of root.querySelectorAll('svg')) if (!svg.closest('svg:not(:scope)')) { const r = svg.getBoundingClientRect(); out.images.push({ svg: svg.outerHTML, w: Math.round(r.width), h: Math.round(r.height), ...ctx(svg) }); }

  // The page skeleton: large containers under the root, three levels deep, as layout hints.
  // Overlays (fixed: dialogs, sheets, scrims) are listed apart so they don't multiply the layouts.
  const first = (el) => '.' + el.getAttribute('class').trim().split(/\s+/)[0];
  const fixed = (el) => getComputedStyle(el).position === 'fixed';
  const big = (el) => { const r = el.getBoundingClientRect(); return el.getAttribute('class') && !fixed(el) && (r.width >= innerWidth * 0.25 || r.height >= innerHeight * 0.5); };
  const sig = (el, d) => { const kids = d < 3 ? [...el.children].filter(big) : []; return kids.length ? `${first(el)} > (${kids.map((k) => sig(k, d + 1)).join(' | ')})` : first(el); };
  const overlays = [...new Set([...root.querySelectorAll('[class]')].filter((el) => fixed(el) && el.getBoundingClientRect().width > 0 && !/scrim|backdrop|overlay/i.test(el.getAttribute('class'))).map(first))];
  out.skeleton = [...root.children].filter(big).map((k) => sig(k, 1)).join(' | ');
  out.overlays = overlays;
  out.counts.elements = els.length;
  return out;
}

async function capture(dir, work, flags) {
  const b = await browser();
  const page = await b.newPage({ viewport: DESKTOP });
  if (flags.root) await page.addInitScript((r) => { window.__dsRoot = r; }, flags.root);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message)));
  let states = await discoverStates(page, dir, flags.states);
  if (flags.phone) {
    // A file that draws its own phone states already has its phone screens: rendering its desktop states
    // at 390 px too would ask for phone screens nobody drew. --phone fills in only files with none.
    const drawn = new Set(states.filter((s) => s.width && s.width < 768).map((s) => s.file));
    if (drawn.size) console.warn(`--phone skipped ${[...drawn].join(', ')}: they draw their own phone states.`);
    states = states.concat(states.filter((s) => !s.width && !drawn.has(s.file)).map((s) => ({ ...s, state: s.state + '@390', width: 390 })));
  }
  const tokens = {}, usage = {}, blocks = {}, controls = new Map(), fontFaces = new Set(), cssByFile = {}, images = new Map();
  for (const s of states) {
    await show(page, dir, s);
    const ev = await page.evaluate(pageEvidence);
    Object.assign(tokens, ev.tokens);
    for (const [k, m] of Object.entries(ev.usage)) { usage[k] ||= {}; for (const [v, n] of Object.entries(m)) usage[k][v] = (usage[k][v] || 0) + n; }
    for (const [k, v] of Object.entries(ev.blocks)) {
      const b2 = (blocks[k] ||= { n: 0, w: 0, h: 0, desc: 0, states: [], tags: {}, mods: {}, text: v.text });
      b2.n += v.n; b2.w += v.w; b2.h += v.h; b2.desc += v.desc; b2.states.push(`${s.file}#${s.state}`);
      Object.assign(b2.tags, v.tags); Object.assign(b2.mods, v.mods);
    }
    for (const c of ev.controls) { const key = c.tag + '|' + c.cls; const e = controls.get(key) || { ...c, n: 0, states: new Set() }; e.n++; e.states.add(s.file); controls.set(key, e); }
    ev.fontFaces.forEach((f) => fontFaces.add(f));
    ev.sheets.forEach((t) => (cssByFile[s.file] ||= new Set()).add(t));
    for (const im of ev.images) { const key = crypto.createHash('sha1').update(im.svg || im.src || '').digest('hex').slice(0, 12); if (!images.has(key)) images.set(key, { ...im, key, first: `${s.file}#${s.state}`, states: new Set() }); images.get(key).states.add(`${s.file}#${s.state}`); }
    s.skeleton = ev.skeleton; s.overlays = ev.overlays;
    s.darkScheme = ev.counts.darkScheme;
    fs.mkdirSync(path.join(work, 'screenshots'), { recursive: true });
    await page.screenshot({ path: path.join(work, 'screenshots', `${path.basename(s.file, '.html')}--${s.state.replace(/[^\w@-]/g, '_')}.png`), fullPage: false, animations: 'disabled' });
  }
  await b.close();

  // Assets: write each image once. data: URIs and inline SVG are saved as files.
  const assetList = [];
  fs.rmSync(path.join(work, 'assets'), { recursive: true, force: true });
  for (const im of images.values()) {
    let name = null;
    // A readable name from the image's label or the text beside it, plus a short hash to keep it unique.
    const slug = (im.label || im.near || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
    im.key = slug ? `${slug}--${im.key.slice(0, 6)}` : im.key;
    if (im.svg) { name = `${im.key}.svg`; write(path.join(work, 'assets', name), im.svg.includes('xmlns') ? im.svg : im.svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"')); }
    else if (im.src.startsWith('data:')) { const m = im.src.match(/^data:image\/([\w+.-]+);base64,(.*)$/); if (m) { name = `${im.key}.${m[1].replace('svg+xml', 'svg').replace('jpeg', 'jpg')}`; write(path.join(work, 'assets', name), Buffer.from(m[2], 'base64')); } }
    else if (im.src.startsWith('file:')) { const src = new URL(im.src).pathname; if (fs.existsSync(src)) { name = `${im.key}-${path.basename(src)}`; fs.mkdirSync(path.join(work, 'assets'), { recursive: true }); fs.copyFileSync(src, path.join(work, 'assets', name)); } }
    if (name) checkBytes(path.join(work, 'assets', name));
    assetList.push({ file: name, label: im.label, near: im.near, parent: im.parent, size: `${im.w}x${im.h}`, src: name ? undefined : im.src.slice(0, 120), states: [...im.states].length, seenIn: [...im.states].slice(0, 6) });
  }
  write(path.join(work, 'assets', 'manifest.json'), assetList);

  // Up to 8 states that show a block, spread across files and widths: first one per file, then a phone one per file.
  const phone = new Set(states.filter((s) => s.width && s.width < 768).map((s) => `${s.file}#${s.state}`));
  const spread = (list) => { const out = [], seen = new Set();
    for (const want of [false, true]) for (const st of list) { const f = st.split('#')[0] + (want ? '@p' : '');
      if (phone.has(st) === want && !seen.has(f)) { seen.add(f); out.push(st); } }
    for (const st of list) if (out.length < 8 && !out.includes(st)) out.push(st);
    return out.slice(0, 8); };
  const rank = (m) => Object.entries(m).sort((a, b) => b[1] - a[1]);
  const toRgb = (v) => { const m = v.trim().match(/^#([0-9a-f]{3,8})$/i); if (!m) return v.trim().toLowerCase(); let h = m[1]; if (h.length <= 4) h = [...h].map((c) => c + c).join('');
    const n = (i) => parseInt(h.slice(i, i + 2), 16); return h.length === 8 && h.slice(6) !== 'ff' ? `rgba(${n(0)}, ${n(2)}, ${n(4)}, ${+(n(6) / 255).toFixed(3)})` : `rgb(${n(0)}, ${n(2)}, ${n(4)})`; };
  const tokenValues = new Set(Object.values(tokens).map(toRgb));
  const tokenByValue = {}; for (const [k, v] of Object.entries(tokens)) (tokenByValue[toRgb(v)] ||= []).push(k);
  const usageOut = {};
  for (const [k, m] of Object.entries(usage)) usageOut[k] = rank(m).map(([v, n]) => ({ value: v, n }));
  const inventory = Object.entries(blocks).map(([k, v]) => ({
    block: k, n: v.n, states: [...new Set(v.states)].length, avgSize: `${Math.round(v.w / v.n)}x${Math.round(v.h / v.n)}`,
    avgDescendants: Math.round(v.desc / v.n), tags: Object.keys(v.tags), modifiers: Object.keys(v.mods).slice(0, 12), text: v.text, seenIn: spread([...new Set(v.states)]),
  })).sort((a, b) => b.states - a.states || b.n - a.n);
  const controlsOut = [...controls.values()].map((c) => ({ ...c, states: [...c.states] })).sort((a, b) => b.n - a.n);

  if (flags.root) states.forEach((s) => { s.root = flags.root; });
  // width 0 means "desktop default" to this script; spell out the real viewport so nobody reads it as 0 px.
  states.forEach((s) => { s.viewport = s.width && s.width < 768 ? { width: s.width, height: PHONE.height } : { ...DESKTOP }; });
  write(path.join(work, 'states.json'), states);
  write(path.join(work, 'tokens.json'), tokens);
  write(path.join(work, 'usage.json'), usageOut);
  write(path.join(work, 'inventory.json'), { blocks: inventory, controls: controlsOut, assets: assetList });
  // Embedded fonts (data: URLs) become files in fonts/, so fonts.css stays small and readable.
  fs.rmSync(path.join(work, 'fonts'), { recursive: true, force: true });
  const faceList = [];
  const faceCss = [...fontFaces].map((rule) => {
    const get = (k) => (rule.match(new RegExp(`${k}:\\s*([^;]+);`)) || [])[1]?.trim() || '';
    const family = get('font-family').replace(/["']/g, ''), weight = get('font-weight') || '400', style = get('font-style') || 'normal';
    const files = [];
    const out = rule.replace(/url\("?data:([^;,"]+)?(;base64)?,([^")]+)"?\)/g, (m, mime = '', b64, data) => {
      const ext = /woff2/.test(mime) ? 'woff2' : /woff/.test(mime) ? 'woff' : /otf|opentype/.test(mime) ? 'otf' : 'ttf';
      const name = `${family}-${weight}${style === 'normal' ? '' : '-' + style}`.replace(/[^\w-]+/g, '-') + `.${ext}`;
      write(path.join(work, 'fonts', name), b64 ? Buffer.from(data, 'base64') : decodeURIComponent(data));
      checkBytes(path.join(work, 'fonts', name)); files.push(name); return `url("fonts/${name}")`;
    });
    faceList.push({ family, weight, style, files: files.length ? files : [(rule.match(/url\(([^)]+)\)/) || [])[1] || '(no url)'] });
    return out;
  });
  write(path.join(work, 'fonts.css'), faceCss.join('\n\n'));
  fs.rmSync(path.join(work, 'css'), { recursive: true, force: true });
  for (const [f, set] of Object.entries(cssByFile)) write(path.join(work, 'css', cssName(f)), [...set].join('\n'));

  // A short summary the agent reads first.
  const shadows = (usageOut['box-shadow'] || []).reduce((a, x) => a + x.n, 0);
  const gradients = (usageOut.gradient || []).reduce((a, x) => a + x.n, 0);
  const rawColors = ['color', 'background-color'].flatMap((k) => usageOut[k] || []).filter((x) => !tokenValues.has(x.value.toLowerCase()));
  for (const k of ['color', 'background-color']) for (const x of usageOut[k] || []) x.token = (tokenByValue[x.value.toLowerCase()] || []).join(' ') || null;
  write(path.join(work, 'usage.json'), usageOut);
  const lines = [
    `# Capture summary`, '',
    `${htmlFiles(dir).length} prototypes, ${states.length} states (${states.filter((s) => s.width && s.width < 768).length} at phone width).`,
    `${Object.keys(tokens).length} custom properties on :root. ${fontFaces.size} @font-face rules. ${assetList.length} distinct images and SVGs.`,
    '', 'Font faces (fonts.css; embedded files saved in fonts/):', ...faceList.map((f) => `- ${f.family} ${f.weight} ${f.style}: ${f.files.join(', ')}`), '',
    `Box shadows on ${shadows} elements; gradients on ${gradients}. Dark-scheme media rules: ${states.some((s) => s.darkScheme) ? 'present' : 'none'}.`,
    `Font families in use: ${(usageOut['font-family'] || []).slice(0, 6).map((x) => `${x.value} (${x.n})`).join('; ')}.`,
    `Font sizes in use: ${(usageOut['font-size'] || []).slice(0, 14).map((x) => x.value).join(', ')}.`,
    `Radii in use: ${(usageOut['border-radius'] || []).slice(0, 12).map((x) => x.value).join(', ')}.`,
    `Spacing in use: ${(usageOut.space || []).slice(0, 16).map((x) => x.value).join(', ')}.`,
    `Colors in use that match no :root token: ${[...new Set(rawColors.map((x) => x.value))].slice(0, 12).join('; ') || 'none'}${rawColors.length > 12 ? ` and ${rawColors.length - 12} more` : ''}.`,
    `Class blocks: ${inventory.length}; seen in 2 or more states: ${inventory.filter((b) => b.states > 1).length}. Interactive element kinds: ${controlsOut.length}.`,
    errors.length ? `Script errors while loading: ${[...new Set(errors)].slice(0, 5).join(' | ')}` : 'No script errors while loading.', '',
    '## Assets (assets/manifest.json has the full context)', '',
    ...assetList.map((a) => `- ${a.file || a.src}: ${a.size}${a.label ? `, labeled "${a.label}"` : ''}${a.near && a.near !== a.label ? `, next to "${a.near}"` : ''}${a.parent ? ` in .${a.parent.split(/\s+/)[0]}` : ''}; ${a.states} states`), '',
    '## Page skeletons (layout hints: large containers under the root, by prototype)', '',
    ...Object.entries(states.reduce((m, s) => { if (s.skeleton) ((m[s.file] ||= {})[s.skeleton] ||= []).push(s.state); return m; }, {}))
      .flatMap(([f, sk]) => [`${f}:`, ...Object.entries(sk).map(([k, st]) => `- ${k}  (${st.length} states: ${st.slice(0, 4).join(', ')}${st.length > 4 ? ', …' : ''})`)]), '',
    '## Overlays (fixed elements: dialogs, sheets, menus)', '',
    ...Object.entries(states.reduce((m, s) => { for (const o of s.overlays || []) (m[o] ||= []).push(`${s.file}#${s.state}`); return m; }, {}))
      .map(([o, st]) => `- ${o}: ${st.length} states, e.g. ${st.slice(0, 3).join(', ')}`), '',
      `Made by ds.mjs ${VERSION}.`, '',
    'Next: run `candidates` for a ranked list and a draft patterns.json, read it with the screenshots, then write patterns.json (see SKILL.md).',
  ];
  write(path.join(work, 'SUMMARY.md'), lines.join('\n'));
  console.log(lines.join('\n'));
}

// ---------- extract ----------
async function extract(dir, work, configPath, flags = {}) {
  const raw = fs.readFileSync(configPath, 'utf8');
  const todos = (raw.match(/TODO/g) || []).length;
  if (todos || /"draft":\s*true/.test(raw)) { console.error(`${configPath} is still a draft (${todos} TODOs${/"draft":\s*true/.test(raw) ? ', "draft": true' : ''}). Edit it against the screenshots, fill in every TODO and remove "draft", then run extract again.`); process.exit(1); }
  let cfg; try { cfg = JSON.parse(raw); } catch (e) { console.error(`${configPath} is not valid JSON: ${e.message}`); process.exit(1); }
  checkConfig(cfg, configPath);
  const states = JSON.parse(fs.readFileSync(path.join(work, 'states.json'), 'utf8'));
  const root = cfg.root || states[0]?.root;
  const gaps = screenGaps(cfg, states);
  const b = await browser();
  const page = await b.newPage({ viewport: DESKTOP });
  if (root) await page.addInitScript((r) => { window.__dsRoot = r; }, root);
  fs.mkdirSync(path.join(work, 'ref'), { recursive: true });
  const missing = [], checked = [];
  // Finds the sample the same way everywhere: inside the root, the nth match of the selector.
  const pick = ([sel, nth]) => {
    const root = (window.__dsRoot && document.querySelector(window.__dsRoot)) || document.querySelector('[data-prototype-root]') || document.body;
    // ":scope" is the whole page: the root itself. Screens use it, so the frame is always included.
    if (sel.trim() === ':scope') return { root, all: [root], e: root };
    let all; try { all = root.querySelectorAll(sel); } catch { return { bad: true }; }
    return { root, all, e: all[nth || 0] };
  };
  let shown = '';
  for (const pt of cfg.patterns) {
    pt.out = [];
    for (const smp of pt.samples) {
      const where = `${smp.file}#${smp.state}`, label = `${pt.id}: "${smp.selector}"[${smp.nth || 0}] in ${where}`;
      const s = states.find((x) => x.file === smp.file && x.state === smp.state);
      if (!s) { const near = states.filter((x) => x.file === smp.file).map((x) => x.state).slice(0, 8); missing.push(`${pt.id}: no state ${where}. States in ${smp.file}: ${near.join(', ') || '(file not captured)'}`); continue; }
      // --check reuses a state already on screen; a full run reloads it, since screenshots change the page.
      if (!flags.check || shown !== where) { await show(page, dir, s); shown = where; }
      // A focus sample (a skip link, a focus ring) is photographed with keyboard focus on the element.
      if (smp.focus) { await page.evaluate(([pickSrc, sel, nth, mirror]) => { const { e } = (0, eval)(pickSrc)([sel, nth]); (0, eval)(mirror)(e); }, [`(${pick})`, smp.selector, smp.nth || 0, FOCUS_MIRROR]); await page.waitForTimeout(100); shown = ''; }
      const r = await page.evaluate(([pickSrc, sel, nth]) => {
        const { root, all, e, bad } = (0, eval)(pickSrc)([sel, nth]);
        if (bad) return { bad: true };
        const vis = (el) => { const rc = el.getBoundingClientRect(), st = getComputedStyle(el); return rc.width > 0 && rc.height > 0 && st.visibility !== 'hidden' && st.display !== 'none'; };
        if (!e) {
          // Similar classes that do exist here: same block (before -- or the last -), so a guessed modifier shows its real siblings.
          const present = new Set([...root.querySelectorAll('[class]')].flatMap((el) => [...el.classList]));
          const want = (sel.match(/\.[\w-]+/g) || []).map((c) => c.slice(1)).filter((c) => !present.has(c));
          const like = [...new Set(want.flatMap((c) => { const stem = c.includes('--') ? c.split('--')[0] : c.replace(/-[^-]+$/, '');
            return [...present].filter((x) => x !== c && (x === stem || x.startsWith(stem + '-'))); }))].slice(0, 10);
          return { found: all.length, inDocument: document.querySelectorAll(sel).length, absent: want, like };
        }
        if (!vis(e)) return { hidden: true, found: all.length, visible: [...all].map((x, i) => vis(x) ? i : -1).filter((i) => i >= 0).slice(0, 6) };
        const anc = []; let a = e.parentElement;
        while (a && a !== root && a !== document.body) { anc.unshift({ tag: a.tagName.toLowerCase(), cls: a.getAttribute('class') || '' }); a = a.parentElement; }
        const rc = e.getBoundingClientRect(); const h = document.documentElement, bd = document.body;
        // A column stretched by its parent shrinks once cut out: keep its measured height as a minimum.
        const st = getComputedStyle(e); const px = (k) => parseFloat(st[k]) || 0;
        const mw = st.boxSizing === 'border-box' ? rc.width : rc.width - px('paddingLeft') - px('paddingRight') - px('borderLeftWidth') - px('borderRightWidth');
        const mh = st.boxSizing === 'border-box' ? rc.height : rc.height - px('paddingTop') - px('paddingBottom') - px('borderTopWidth') - px('borderBottomWidth');
        // Mark the sample so the frame can pin it: a fixed or absolute dialog or sheet sits
        // where its viewport put it, so it is drawn in place at the frame's top left instead.
        // The color the sample sits on: the first ancestor with a background. The frame neutralizes
        // ancestors, so a light wordmark on a dark bar would otherwise land on white.
        let bg = ''; for (let b = e.parentElement; b && !bg; b = b.parentElement) { const c2 = getComputedStyle(b).backgroundColor; if (c2 && !/^(transparent|rgba\(0, 0, 0, 0\))$/.test(c2)) bg = c2; }
        // An in-page link (a skip link) needs its target to work: keep the target's opening tag for Show code.
        const targets = [...new Set([...(e.matches('a[href^="#"]') ? [e] : []), ...e.querySelectorAll('a[href^="#"]')].map((l) => l.getAttribute('href').slice(1)).filter(Boolean))]
          .map((id) => document.getElementById(id)).filter((t) => t && !e.contains(t))
          .map((t) => `${t.outerHTML.match(/^<[^>]*>/)[0]}…</${t.tagName.toLowerCase()}>`).slice(0, 3);
        const c = e.cloneNode(true); const pos = getComputedStyle(e).position; c.setAttribute('data-ds-sample', pos === 'fixed' ? 'fixed' : /^(absolute|sticky)$/.test(pos) ? 'pinned' : '');
        // The prototypes' own scripts are authoring runtime (the state switcher re-renders
        // states[0] when no hash matches). In a story iframe they would replace the captured
        // state with the file's first one: the frames show prototype markup and CSS, never
        // prototype scripts. frameDoc's own focus script is added later, from o.focus.
        for (const sc of c.querySelectorAll('script')) sc.remove();
        return { html: c.outerHTML, text: e.innerText, targets, w: Math.ceil(rc.width), h: Math.ceil(rc.height), anc,
          rootId: root.id || '', hc: h.getAttribute('class') || '', hs: h.getAttribute('style') || '', bc: bd.getAttribute('class') || '', bs: bd.getAttribute('style') || '',
          vw: innerWidth, vh: innerHeight, mh: Math.round(mh * 100) / 100, mw: Math.round(mw * 100) / 100, bg,
          fx: Math.round((rc.left - Math.floor(rc.left)) * 100) / 100, fy: Math.round((rc.top - Math.floor(rc.top)) * 100) / 100 };
      }, [`(${pick})`, smp.selector, smp.nth || 0]);
      if (r.bad) { missing.push(`${label}: not a valid CSS selector`); continue; }
      if (r.hidden) { missing.push(`${label}: found but hidden (0 size or display none). ${r.visible.length ? `Visible matches here: nth ${r.visible.join(', ')}` : 'No match is visible in this state: pick a state that shows it (see the screenshots)'}`); continue; }
      if (!r.html) { missing.push(`${label}: not found (${r.found} matches; nth counts from 0)${r.absent?.length ? `. No ${r.absent.map((c) => '.' + c).join(', ')} in this state` : ''}${r.like?.length ? `; similar classes here: ${r.like.map((c) => '.' + c).join(' ')}` : ''}${r.inDocument > r.found ? `. ${r.inDocument} match outside the root: is it portaled out?` : ''}`); continue; }
      if (flags.check) { checked.push(`ok  ${label}: ${r.w}x${r.h}`); continue; }
      const story = storyExport(smp, pt.out);
      const shot = `ref/${pt.id}--${story}.png`;
      const one = await page.evaluateHandle(([pickSrc, sel, nth]) => (0, eval)(pickSrc)([sel, nth]).e, [`(${pick})`, smp.selector, smp.nth || 0]);
      const handles = [one.asElement()];
      // Hide the prototype's own chrome (a state switcher can float over the sample): every
      // element outside the root, unless it holds the sample (a dialog portaled out of the root).
      // For a screen, chrome in the page flow is removed outright, so the root starts at the top as in the real app.
      if (handles[0]) await handles[0].evaluate((el, [rootSel, screen]) => {
        const root = (rootSel && document.querySelector(rootSel)) || document.body;
        for (let n = root; n && n !== document.body; n = n.parentElement)
          for (const sib of n.parentElement ? n.parentElement.children : []) if (sib !== n && !sib.contains(el) && !['SCRIPT', 'STYLE', 'LINK'].includes(sib.tagName)) {
            const inFlow = ['static', 'relative', 'sticky'].includes(getComputedStyle(sib).position);
            sib.style.setProperty(screen && inFlow ? 'display' : 'visibility', screen && inFlow ? 'none' : 'hidden', 'important');
          }
      }, [root, (pt.kind === 'screen' || (pt.kind === 'layout' && r.h >= r.vh))]);
      // A fixed bar or dock that floats over the sample is not part of it: the story renders the
      // sample alone. Hide every fixed or sticky element that neither holds the sample nor sits
      // inside it, for this picture only. All of them, not just the overlapping ones: a sample
      // taller than the viewport is scrolled while it is photographed, which moves them onto it.
      // visibility keeps the layout as it was.
      // A frame as tall as the viewport is shot the same way.
      // A screen is what a person sees: the viewport at the top of the page, with its fixed bars,
      // dock and any open sheet or dialog where they really sit. Never a full-length element shot,
      // which scrolls the page and moves fixed overlays to wherever the scroll stopped.
      if ((pt.kind === 'screen' || (pt.kind === 'layout' && r.h >= r.vh))) {
        await page.evaluate(() => { for (const e of document.querySelectorAll('*')) if (e.scrollTop) e.scrollTop = 0; scrollTo(0, 0); });
        try { await page.screenshot({ path: path.join(work, shot), animations: 'disabled', clip: { x: 0, y: 0, width: r.vw, height: r.vh } }); }
        catch (err) { missing.push(`${label}: screenshot failed (${String(err.message).split('\n')[0]})`); continue; }
        pt.out.push({ ...smp, ...r, w: r.vw, h: r.vh, viewport: true, story, shot });
        continue;
      }
      if (handles[0]) await handles[0].evaluate((el) => {
        for (const o of document.querySelectorAll('body *')) {
          if (o === el || o.contains(el) || el.contains(o)) continue;
          const pos = getComputedStyle(o).position; if (pos !== 'fixed' && pos !== 'sticky') continue;
          o.dataset.dsHid = o.style.visibility || '-'; o.style.setProperty('visibility', 'hidden', 'important');
        }
      });
      // A focus ring is drawn outside the element: a focus sample keeps a margin round it, so the ring shows whole.
      const pad = smp.focus ? 8 : 0, box = pad ? await handles[0].boundingBox() : null;
      try { if (box) await page.screenshot({ path: path.join(work, shot), animations: 'disabled', timeout: 10000, clip: { x: Math.max(0, box.x - pad), y: Math.max(0, box.y - pad), width: box.width + 2 * pad, height: box.height + 2 * pad } });
        else await handles[0].screenshot({ path: path.join(work, shot), animations: 'disabled', timeout: 10000 }); }
      catch (err) { missing.push(`${label}: screenshot failed (${String(err.message).split('\n')[0]})`); continue; }
      finally { await page.evaluate(() => { for (const o of document.querySelectorAll('[data-ds-hid]')) { const v = o.dataset.dsHid; o.style.removeProperty('visibility'); if (v !== '-') o.style.visibility = v; delete o.dataset.dsHid; } }); }
      pt.out.push({ ...smp, ...r, ...(pad ? { w: r.w + 2 * pad, h: r.h + 2 * pad, pad } : {}), story, shot });
    }
  }
  await b.close();
  const total = cfg.patterns.reduce((a, p) => a + p.samples.length, 0);
  // Every screen is a whole-page story: what each finished page is checked against, frame included.
  for (const g of gaps) missing.push(`screen ${g.screen}${g.phone ? ' at 390 px' : ''} (first drawn in ${g.file}#${g.state}) has no "screen" sample. Add one (selector ":scope", parts: its layout), or list it in "screensExcluded" with a reason`);
  if (flags.check) {
    console.log([...checked, ...missing.map((m) => 'BAD ' + m)].join('\n'));
    console.log(`\n${total - missing.length} of ${total} samples OK${missing.length ? `, ${missing.length} to fix` : ''}. Nothing written (--check).`);
    if (missing.length) process.exitCode = 1;
    return;
  }
  write(path.join(work, 'extracted.json'), cfg);
  console.log(missing.length ? `${missing.length} of ${total} samples need fixing (the rest were extracted):\n` + missing.join('\n') : `All samples found: ${total} in ${cfg.patterns.length} patterns.`);
  if (missing.length) process.exitCode = 1;
}

// ---------- composition: what each thing is built from ----------
// A thing's block is the class its sample selector names (".row" → "row"), else the base of its
// root element's first class (".btn btn--primary" → "btn").
// Thing P contains thing Q when Q's block appears inside P's samples. Its direct parts are the
// ones it contains that none of its other contained things already contain.
const baseBlock = (c) => c.split('__')[0].split('--')[0];
const describeProps = (props) => Object.entries(props || {}).map(([k, v]) => `\`${k}\` (${Array.isArray(v) ? v.join(', ') : v})`);
function composition(cfg) {
  // Screens are whole pages: they contain everything, so they are left out of the copy and shared-block checks.
  const pats = cfg.patterns.filter((p) => p.out?.length && p.kind !== 'screen');
  const name = new Map(cfg.patterns.map((p) => [p.id, p.name]));
  const block = new Map(), inner = new Map(), shape = new Map();
  for (const p of pats) {
    const firsts = p.out.map((o) => {
      const named = (String(o.selector || p.samples?.find((x) => x.story === o.story)?.selector || '').trim().split(/[\s>+~]+/).pop().match(/\.([\w-]+)/) || [])[1];
      return baseBlock(named || (o.html.match(/class="([^"]+)"/) || ['', ''])[1].split(/\s+/)[0] || '');
    }).filter(Boolean);
    const top = Object.entries(firsts.reduce((m, b) => ((m[b] = (m[b] || 0) + 1), m), {})).sort((a, b) => b[1] - a[1])[0]?.[0];
    if (top) block.set(p.id, top);
    inner.set(p.id, new Set(p.out.flatMap((o) => [...o.html.matchAll(/class="([^"]+)"/g)].slice(1).flatMap((m) => m[1].split(/\s+/).map(baseBlock)))));
    // Structure without classes, words or attributes, to spot two names for one thing.
    const sk = p.out[0].html.replace(/<(\/?)([a-z0-9-]+)[^>]*>/gi, '<$1$2>').replace(/>[^<]*</g, '><');
    if ((sk.match(/<[a-z]/gi) || []).length >= 4) shape.set(p.id, sk);
  }
  const rank = (p) => LAYERS[p.kind] || 2;
  const contains = new Map(pats.map((p) => [p.id, pats.filter((q) => q.id !== p.id && rank(q) <= rank(p) && block.get(q.id) && block.get(q.id) !== block.get(p.id) && inner.get(p.id).has(block.get(q.id))).map((q) => q.id)]));
  const direct = new Map([...contains].map(([id, qs]) => [id, qs.filter((q) => !qs.some((o) => o !== q && (contains.get(o) || []).includes(q)))]));
  const out = new Map();
  for (const p of cfg.patterns) {
    const declared = p.parts || [], found = direct.get(p.id) || [];
    const reach = new Set(); const walk = (id) => { for (const x of cfg.patterns.find((q) => q.id === id)?.parts || []) if (!reach.has(x)) { reach.add(x); walk(x); } }; walk(p.id);
    out.set(p.id, {
      declared, found,
      // A layout's sample shows a page in its slot: only the frame's own parts count.
      missing: p.kind === 'layout' ? [] : found.filter((q) => !reach.has(q)).map((q) => name.get(q)),
      unseen: p.kind === 'screen' ? [] : declared.filter((q) => block.get(q) && !(contains.get(p.id) || []).includes(q)).map((q) => name.get(q)),
      built: (declared.length ? declared : found).map((q) => name.get(q) + (declared.length ? '' : ' (seen in the samples)')),
      props: describeProps(p.props),
      usedBy: [],
    });
  }
  for (const [id, c] of out) for (const q of c.declared.length ? c.declared : c.found) out.get(q)?.usedBy.push(name.get(id));
  // Copies: two things on the same root block, or the same structure under two names.
  const copies = [];
  const byBlock = [...block].reduce((m, [id, b]) => ((m[b] ||= []).push(id), m), {});
  for (const [b, ids] of Object.entries(byBlock)) if (ids.length > 1) copies.push(`${ids.map((i) => name.get(i)).join(', ')}: all draw .${b}`);
  const byShape = [...shape].reduce((m, [id, sk]) => ((m[sk] ||= []).push(id), m), {});
  for (const ids of Object.values(byShape)) if (ids.length > 1 && new Set(ids.map((i) => block.get(i))).size > 1) copies.push(`${ids.map((i) => name.get(i)).join(', ')}: the same structure under different classes`);
  out.copies = copies;
  // Shared blocks: a class drawn inside 3 or more things that is no thing of its own.
  const own = new Set(block.values());
  const spread = {};
  for (const p of pats) for (const b of new Set([...inner.get(p.id), ...p.out.flatMap((o) => ((o.html.match(/class="([^"]+)"/) || ['', ''])[1]).split(/\s+/).map(baseBlock))])) if (b && !own.has(b)) (spread[b] ||= []).push(p.name);
  // A part of something already listed (.dialog-title under .dialog) is not its own candidate.
  const cands = Object.entries(spread).filter(([, n]) => n.length >= 3).map(([b]) => b);
  const under = (b) => [...own, ...cands].some((o) => o !== b && b.startsWith(o + '-'));
  out.shared = Object.entries(spread).filter(([b, n]) => n.length >= 3 && !under(b)).sort((a, b) => b[1].length - a[1].length).map(([b, n]) => ({ block: b, in: n }));
  return out;
}

// ---------- build ----------
// Headless browsers and nested frames often don't draw :focus-visible for a programmatic focus, so the
// focus ring would be missing from both the reference and the story. Copy every :focus and :focus-visible
// rule onto [data-ds-focus] and set that on the sample: the ring then draws the same way everywhere.
const FOCUS_MIRROR = "(el)=>{if(!el)return;const out=[];const walk=(rs)=>{for(const r of rs){if(r.selectorText){if(/:focus(-visible)?(?![-\\w])/.test(r.selectorText))out.push(r.cssText.replace(/:focus-visible|:focus(?![-\\w])/g,'[data-ds-focus]'));}else if(r.cssRules)walk(r.cssRules);}};for(const sh of document.styleSheets){try{walk(sh.cssRules)}catch{}}const st=document.createElement('style');st.textContent=out.join('\\n');document.head.appendChild(st);el.setAttribute('data-ds-focus','');el.focus({focusVisible:true});}";
const NEUTRAL = 'display:block;width:auto;height:auto;min-height:0;max-width:none;padding:0;margin:0;border:0;background:none;position:static;overflow:visible;transform:none;grid-area:auto';

function frame(o) {
  // The fragment keeps its ancestors' classes (neutralized) so descendant
  // selectors still match, and the frame keeps the prototype's viewport width
  // so media queries match; a crop shows only the fragment.
  let inner = o.html;
  for (const a of [...o.anc].reverse()) {
    const tag = ['main', 'body', 'html'].includes(a.tag) ? 'div' : a.tag;
    inner = `<${tag} class="${esc(a.cls)}" style="${NEUTRAL}">${inner}</${tag}>`;
  }
  const h = o.h;
  const doc = `<!doctype html><html class="${esc(o.hc)}" style="${esc(o.hs)}"><head><meta charset="utf-8"><link rel="stylesheet" href="patterns/${esc(cssName(o.file))}">`
    + `<style>${o.viewport ? '' : 'html,body{margin:0;min-height:0!important;height:auto!important}'}#__frag{width:${o.viewport ? 'auto' : (o.w - 2 * (o.pad || 0)) + 'px'}${o.pad ? `;padding:${o.pad}px;box-sizing:content-box` : ''}${o.bg ? `;background:${o.bg}` : ''}${o.fx || o.fy ? `;position:relative;left:${o.fx || 0}px;top:${o.fy || 0}px` : ''}}[data-ds-sample]{margin:0!important;${o.mh ? `min-height:${o.mh}px;` : ''}${o.mw ? `width:${o.mw}px!important;max-width:none!important;min-width:0!important;flex:none!important` : ''}}[data-ds-sample=pinned]{position:relative!important;inset:auto!important;transform:none!important;translate:none!important}[data-ds-sample=fixed]{position:fixed!important;top:0!important;left:0!important;right:auto!important;bottom:auto!important;transform:none!important;translate:none!important;${o.mw ? `width:${o.mw}px!important;max-width:none!important` : ''}}</style></head>`
    + `<body class="${esc(o.bc)}" style="${esc(o.bs)}"><div ${o.rootId ? `id="${esc(o.rootId)}"` : ''}><div id="__frag">${inner}</div></div>${o.focus ? `<script>addEventListener('load',()=>(${FOCUS_MIRROR})(document.querySelector('[data-ds-sample]')))</script>` : ''}</body></html>`;
  return `<div class="crop" style="width:${o.w}px;height:${h}px"><iframe loading="lazy" title="${esc(o.caption)}" style="width:${o.vw}px;height:${Math.max(h, o.vh || 0)}px" srcdoc="${esc(doc)}"></iframe></div>`;
}

function build(work, out, configPath, flags = {}) {
  const xp = path.join(work, 'extracted.json');
  if (!fs.existsSync(xp)) { console.error(`No ${xp}: run extract first.`); process.exit(1); }
  const cfg = JSON.parse(fs.readFileSync(xp, 'utf8'));
  let meta; try { meta = JSON.parse(fs.readFileSync(configPath, 'utf8')); } catch (e) { console.error(`${configPath} is not valid JSON: ${e.message}`); process.exit(1); }
  checkConfig(meta, configPath);
  const gapsB = screenGaps(meta, JSON.parse(fs.readFileSync(path.join(work, 'states.json'), 'utf8')));
  if (gapsB.length) { console.error(`${gapsB.length} screen${gapsB.length > 1 ? 's have' : ' has'} no whole-page "screen" sample, so nothing would check those pages whole, frame included. Add them, or list them in "screensExcluded" with a reason:\n` + gapsB.map((g) => `- ${g.screen} (${g.file}#${g.state}${g.phone ? ', phone' : ''})`).join('\n')); process.exit(1); }
  // Samples come from extracted.json; title, intro, excluded and the rest come from patterns.json.
  if (sampleSig(meta) !== sampleSig(cfg)) { console.error(`${configPath} changed its patterns or samples after the last extract (ids, names, groups, selectors or story names differ). Run extract again, then build.`); process.exit(1); }
  for (const p of cfg.patterns) {
    const m = meta.patterns.find((x) => x.id === p.id); if (!m) continue;
    Object.assign(p, { kind: m.kind, type: m.type, use: m.use, rules: m.rules, do: m.do, dont: m.dont, a11y: m.a11y, parts: m.parts, props: m.props });
    for (const o of p.out || []) { const sm = m.samples.find((x) => x.story === o.story || (!x.story && x.caption === o.caption)); o.props = sm?.props; }
  }
  // Keep extracted.json's words, parts and props current: library and compare read it.
  write(xp, cfg);
  for (const w of widthSplits(cfg.patterns)) console.warn(w);
  const comp = composition(cfg);
  const title = meta.title || 'Patterns';
  fs.mkdirSync(path.join(out, 'patterns'), { recursive: true });
  fs.rmSync(path.join(out, 'patterns'), { recursive: true, force: true });
  fs.mkdirSync(path.join(out, 'patterns'), { recursive: true });
  for (const f of fs.readdirSync(path.join(work, 'css'))) fs.copyFileSync(path.join(work, 'css', f), path.join(out, 'patterns', f));
  // Foundations render from the real tokens and fonts, served next to the reference CSS.
  if (fs.existsSync(path.join(out, 'tokens.css'))) fs.copyFileSync(path.join(out, 'tokens.css'), path.join(out, 'patterns', 'tokens.css'));
  const fontsCss = fs.existsSync(path.join(out, 'fonts.css')) ? out : work;
  if (fs.existsSync(path.join(fontsCss, 'fonts.css'))) { fs.copyFileSync(path.join(fontsCss, 'fonts.css'), path.join(out, 'patterns', 'fonts.css'));
    if (fs.existsSync(path.join(fontsCss, 'fonts'))) fs.cpSync(path.join(fontsCss, 'fonts'), path.join(out, 'patterns', 'fonts'), { recursive: true }); }
  const groupOf = navGroupOf;
  cfg.patterns.sort((a, b) => (LAYERS[a.kind] || 2) - (LAYERS[b.kind] || 2));
  for (const p of cfg.patterns) p.navGroup = groupOf(p);
  const groups = [...new Set(cfg.patterns.map((p) => p.navGroup))];
  const nav = groups.map((g) => `<div class="g"><div class="gl">${esc(g)}</div>${cfg.patterns.filter((p) => p.navGroup === g).map((p) => `<a href="#${p.id}">${esc(p.name)}</a>`).join('')}</div>`).join('');
  const md = [`# ${title}`, '', meta.intro || '', ''];
  if (meta.notInScope) md.push(`Not in scope, though the prototypes show them: ${meta.notInScope}`, '');
  let body = '';
  for (const g of groups) {
    body += `<h2 class="grp">${esc(g)}</h2>`; md.push(`## ${g}`, '');
    for (const p of cfg.patterns.filter((x) => x.navGroup === g)) {
      const roots = [...new Set(p.out.flatMap((o) => (o.html.match(/class="([^"]+)"/) || ['', ''])[1].split(/\s+/)).filter(Boolean))];
      body += `<section id="${p.id}"><h3>${esc(p.name)}</h3><p class="kind">${esc(p.kind || 'pattern')}</p><p class="use">${esc(p.use || '')}</p><p class="rule">${esc(p.rules || '')}</p>${p.a11y ? `<p class="rule"><b>Accessibility:</b> ${esc(p.a11y)}</p>` : ''}`
        + `<p class="meta">Root: <code>${esc(roots.join(' '))}</code></p>`;
      const c = comp.get(p.id);
      body += c.built.length || c.props.length ? `<p class="meta">${c.built.length ? `Built from: ${esc(c.built.join(', '))}. ` : ''}${c.props.length ? `Props: ${esc(c.props.join('; '))}.` : ''}</p>` : '';
      md.push(`### ${p.name}`, '', `*${p.kind || 'pattern'}.* ${p.use || ''}`, '', p.rules || '', '', ...(p.a11y ? [`Accessibility: ${p.a11y}`, ''] : []), `Root classes: \`${roots.join(' ')}\`.`, '');
      if (c.built.length) md.push(`Built from: ${c.built.join(', ')}.`, '');
      if (c.props.length) md.push(`Props: ${c.props.join('; ')}.`, '');
      if (c.usedBy.length) md.push(`Used in: ${c.usedBy.join(', ')}.`, '');
      for (const o of p.out) {
        body += `<figure><figcaption>${esc(o.caption)} <span>${esc(o.file)}#${esc(o.state)} · ${o.w}×${o.h}</span></figcaption><div class="stage">${frame(o)}</div>`
          + `<details><summary>Words</summary><pre>${esc(o.text.trim())}</pre></details></figure>`;
        md.push(`**${o.caption}** (\`${o.file}#${o.state}\`, ${o.w}×${o.h}${o.props ? `; ${Object.entries(o.props).map(([k, v]) => `${k}: ${v}`).join(', ')}` : ''})`, '', '```text', o.text.trim().replace(/\n\s*\n+/g, '\n'), '```', '');
      }
      body += '</section>';
    }
  }
  const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<style>
body{margin:0;background:#fff;color:#15171c;font:14px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
.wrap{display:grid;grid-template-columns:240px 1fr;min-height:100vh}
nav{position:sticky;top:0;height:100vh;overflow:auto;background:#15171c;color:#c7ccd6;padding:24px 16px;box-sizing:border-box}
nav h1{color:#fff;font-size:20px;margin:0 0 16px}.g{margin-bottom:14px}.gl{font:11px ui-monospace,monospace;text-transform:uppercase;letter-spacing:.08em;color:#a9afbc;margin-bottom:4px}
nav a{display:block;color:#fff;text-decoration:none;padding:2px 0}nav a:hover{text-decoration:underline}
main{padding:32px 40px;min-width:0}.intro{max-width:760px;color:#454a55}
h2.grp{font-size:26px;margin:44px 0 8px;border-top:2px solid #15171c;padding-top:14px}section{margin:24px 0 40px}h3{font-size:19px;margin:0}
.kind{margin:0 0 4px;font:11px ui-monospace,monospace;text-transform:uppercase;letter-spacing:.08em;color:#565b66}.use{margin:0}.rule{margin:2px 0 6px;color:#454a55}.meta{margin:0 0 12px;color:#565b66;font-size:12px}
code{font:12px ui-monospace,monospace}figure{margin:0 0 20px}figcaption{font-weight:600;margin-bottom:6px}figcaption span{font:12px ui-monospace,monospace;color:#565b66;margin-left:8px}
.stage{overflow:auto;background:#f2f3ef;border:1px solid #d9dcd3;border-radius:12px;padding:16px}.crop{overflow:hidden}iframe{border:0;display:block;max-width:none}
details{margin-top:6px}summary{cursor:pointer;color:#565b66;font-size:12px}pre{white-space:pre-wrap;font:12px ui-monospace,monospace;background:#fafaf8;border:1px solid #e6e8e1;border-radius:8px;padding:12px;margin:6px 0 0}
@media (max-width:900px){.wrap{grid-template-columns:1fr}nav{position:static;height:auto}main{padding:20px 16px}}
</style></head><body><div class="wrap"><nav><h1>${esc(title)}</h1>${nav}</nav><main><p class="intro">${esc(meta.intro || '')}</p>${meta.notInScope ? `<p class="intro"><b>Not in scope:</b> ${esc(meta.notInScope)}</p>` : ''}${body}</main></div></body></html>`;
  write(path.join(out, 'patterns.html'), page);
  // Coverage: repeated class blocks that no sample contains.
  const inv = JSON.parse(fs.readFileSync(path.join(work, 'inventory.json'), 'utf8'));
  const covered = new Set(cfg.patterns.flatMap((p) => p.out.flatMap((o) => [...o.html.matchAll(/class="([^"]+)"/g)].flatMap((m) => m[1].split(/\s+/).map((c) => c.split('__')[0])))));
  const excluded = new Set((meta.excluded || []).map(blockName).filter(Boolean));
  const gaps = inv.blocks.filter((b) => b.states > 1 && b.avgDescendants >= 2 && !covered.has(b.block) && !excluded.has(b.block));
  write(path.join(work, 'coverage.json'), { covered: covered.size, gaps, composition: Object.fromEntries([...comp].map(([id, c]) => [id, { declared: c.declared, found: c.found, missing: c.missing, unseen: c.unseen }])), copies: comp.copies, shared: comp.shared });
  console.log(gaps.length ? `Repeated blocks in no pattern (add them, or list them in "excluded" with a reason): ${gaps.slice(0, 25).map((g) => `${g.block} (${g.states} states)`).join(', ')}${gaps.length > 25 ? ` and ${gaps.length - 25} more` : ''}` : 'Every repeated block is in a pattern or excluded.');
  write(path.join(out, 'PATTERNS.md'), md.join('\n'));
  // Reuse: report what looks copied or left out of a part list, so the agent fixes the plan, not the code.
  const missing = [...comp].filter(([, c]) => c.missing.length), unseen = [...comp].filter(([, c]) => c.unseen.length);
  if (comp.copies.length) console.log(`Possible copies (make one thing with a prop or variant, or say in "rules" why they differ):\n${comp.copies.map((x) => '  - ' + x).join('\n')}`);
  const shared = comp.shared.filter((x) => !excluded.has(x.block));
  if (shared.length) console.log(`Shared blocks with no component of their own (make each a component and list it in "parts", or put it in "excluded" with a reason, such as "only spacing"):\n${shared.slice(0, 15).map((x) => `  - .${x.block}: in ${x.in.length} things (${x.in.slice(0, 4).join(', ')}${x.in.length > 4 ? ', …' : ''})`).join('\n')}${shared.length > 15 ? `\n  and ${shared.length - 15} more in coverage.json` : ''}`);
  if (missing.length) console.log(`Parts the samples show but "parts" doesn't list (add them, so each is built once and reused):\n${missing.map(([id, c]) => `  - ${id}: ${c.missing.join(', ')}`).join('\n')}`);
  if (unseen.length) console.log(`Parts listed but not seen in any sample (check the id, or add a sample that shows it):\n${unseen.map(([id, c]) => `  - ${id}: ${c.unseen.join(', ')}`).join('\n')}`);
  if (flags.storybook) {
    const prefix = flags.prefix || meta.storybookPrefix || 'Patterns';
    const sb = writeStories(cfg, meta, flags.storybook, flags.renderer || meta.storybookRenderer || 'react', prefix, comp);
    const fnd = writeFoundations(out, meta, flags.storybook, flags.renderer || meta.storybookRenderer || 'react', cfg);
    console.log(fnd ? `Wrote ${fnd} Foundations stories (tokens, type, space, the rules of the look and the guide) to ${path.join(flags.storybook, 'foundations')}.` : 'No Foundations stories: write design/system/tokens.css (step 2) into the build output folder first, then build again.');
    write(path.join(out, 'STORYBOOK.md'), sb.contract);
    const n = cfg.patterns.reduce((a, p) => a + p.out.length + p.out.filter((o) => o.focus).length, 0);
    console.log(`Wrote ${sb.files} reference story files (${n} stories) to ${flags.storybook} and the story contract to ${path.join(out, 'STORYBOOK.md')}. Storybook is ready when index.json lists ${n} stories with ids starting "reference-"; it fills in gradually, so poll until the count stops changing.`);
  }
  console.log(`Wrote ${path.join(out, 'patterns.html')} (${Math.round(page.length / 1024)} KB) and PATTERNS.md: ${cfg.patterns.length} patterns, ${cfg.patterns.reduce((a, p) => a + p.out.length, 0)} samples.`);
}

// ---------- storybook: reference stories and the story contract ----------
// One CSF file per pattern under <dir>/<group>/, titled "Reference/<Group>/<Name>".
// Each story shows the prototype's own sample, live, in an iframe that loads the
// prototype CSS from /design-reference/ (add it to staticDirs). The real
// component's stories use the same export names under "<prefix>/<Group>/<Name>",
// so `compare` can pair them.
const slugFile = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
function frameDoc(o, cssHref) {
  let inner = o.html;
  for (const a of [...o.anc].reverse()) {
    const tag = ['main', 'body', 'html'].includes(a.tag) ? 'div' : a.tag;
    inner = `<${tag} class="${esc(a.cls)}" style="${NEUTRAL}">${inner}</${tag}>`;
  }
  return `<!doctype html><html class="${esc(o.hc)}" style="${esc(o.hs)}"><head><meta charset="utf-8"><link rel="stylesheet" href="${cssHref}/${cssName(o.file)}">`
    + `<style>${o.viewport ? '' : 'html,body{margin:0;min-height:0!important;height:auto!important}'}#__frag{width:${o.viewport ? 'auto' : (o.w - 2 * (o.pad || 0)) + 'px'}${o.pad ? `;padding:${o.pad}px;box-sizing:content-box` : ''}${o.bg ? `;background:${o.bg}` : ''}${o.fx || o.fy ? `;position:relative;left:${o.fx || 0}px;top:${o.fy || 0}px` : ''}}[data-ds-sample]{margin:0!important;${o.mh ? `min-height:${o.mh}px;` : ''}${o.mw ? `width:${o.mw}px!important;max-width:none!important;min-width:0!important;flex:none!important` : ''}}[data-ds-sample=pinned]{position:relative!important;inset:auto!important;transform:none!important;translate:none!important}[data-ds-sample=fixed]{position:fixed!important;top:0!important;left:0!important;right:auto!important;bottom:auto!important;transform:none!important;translate:none!important;${o.mw ? `width:${o.mw}px!important;max-width:none!important` : ''}}</style></head>`
    + `<body class="${esc(o.bc)}" style="${esc(o.bs)}"><div ${o.rootId ? `id="${esc(o.rootId)}"` : ''}><div id="__frag">${inner}</div></div>${o.focus ? `<script>addEventListener('load',()=>(${FOCUS_MIRROR})(document.querySelector('[data-ds-sample]')))</script>` : ''}</body></html>`;
}
function writeStories(cfg, meta, dir, renderer, prefix, comp) {
  const cssHref = (meta.storybookCss || '/design-reference').replace(/\/$/, '');
  const contract = [`# Storybook contract`, '',
    'The real Storybook is arranged by layer, like the reference: `Foundations/` (generated from tokens.css), `Components/<Name>`, `Patterns/<Area>/<Name>`, `Layouts/<Name>` and `Screens/<Area>/<Name>`. Each title below gets stories with the same export names as its reference under `Reference/…`, showing the state in its caption with the exact words. `compare` checks every one against the prototype.', '',
    'Every real story file:',
    '- sets `component` to the real component and `tags: [\'autodocs\']`, so each one has a docs page;',
    '- gives every prop listed below as `args`, typed as a TypeScript union (`tone: \'neutral\' | \'warning\'`) so React docgen makes its control, or with `argTypes` controls for its values, so a person can try each state;',
    '- for a thing drawn on both widths (a menu, search or navigation), has its desktop and phone stories in one file: one component that adapts, not a phone copy;',
    '- shows behavior, not only pictures: a thing whose look depends on focus, hover or opening (a skip link, a menu, a tooltip) has a story at rest and a `play` function that does what a person does (press Tab, open it) and checks the result, so the change itself is tested;',
    '- shows a thing that only works in context in a small page frame (a skip link with the `<main id="main" tabindex="-1">` it jumps to; a toast with the page under it);',
    '- puts the use, rules and accessibility notes below in `parameters.docs.description.component`.', '',
    'Layouts are real components with a slot (`children`) for the page. The app shell is built first, before any screen, and every signed-in screen renders inside it: a `Screens/…` story is the real app shell, the real patterns and seed data, composed, never a page drawn without its frame. A page is done when its screen stories match.', '',
    'Run `node ds.mjs compare <storybook-url> <work-dir>` to check the real stories, or `--prefix Reference` to check the reference.', '',
    'Storybook setup: serve the reference CSS with `staticDirs: [{ from: \'<path to design/system/patterns>\', to: \'' + cssHref + '\' }]` in `.storybook/main`. Phone samples set `parameters.viewport.defaultViewport` to `ds390` (390 x 844); add that viewport if the project uses the viewport addon.', ''];
  let files = 0;
  for (const p of cfg.patterns) {
    if (!p.out.length) continue;
    const title = sbTitle(p, true);
    const desc = docsFor(p);
    // Controls: each prop in patterns.json becomes a control. Changing one shows the prototype sample drawn
    // with that combination; a combination no prototype draws says so, which marks a design gap.
    const propDefs = Object.entries(p.props || {});
    const matchKeys = propDefs.filter(([, v]) => Array.isArray(v) || v === 'boolean').map(([k]) => k);
    const dflt = (v, o) => (Array.isArray(v) ? v[0] : v === 'boolean' ? false : ((t) => (t && !t.includes('\n') && t.length <= 80 ? t : ''))((o?.text || '').trim()));
    const propArgs = (o) => Object.fromEntries(propDefs.map(([k, v]) => [k, o.props && k in o.props ? (v === 'boolean' ? o.props[k] === true || o.props[k] === 'true' : o.props[k]) : dflt(v, o)]));
    // A focus sample also gets an at-rest story: the same frame with nothing focused, so the page shows
    // what a person sees before pressing Tab (for a skip link, nothing) and lets them press Tab to see it.
    // Its sample isn't pinned, so the prototype's own hiding (a transform, an offset) still applies.
    const rest = p.out.filter((o) => o.focus);
    const frames = [...p.out, ...rest.map((o) => ({ ...o, focus: false, html: o.html.replace(/data-ds-sample="(pinned|fixed)"/, 'data-ds-sample="rest"') }))].map((o) => ({ doc: frameDoc(o, cssHref), w: o.w, h: o.h, vw: o.vw, vh: o.viewport ? o.h : Math.max(o.h, o.vh || (o.vw < 768 ? 844 : 1000)), props: propArgs(o) }));
    const stories = p.out.map((o, i) => {
      const lines = o.text.trim().split(/\n\s*/).filter(Boolean);
      const said = lines.length === 0 ? '' : lines.length === 1 ? `Exact words: "${lines[0]}"` : `Exact words, in order:\n\n${lines.slice(0, 40).map((l) => `- ${l}`).join('\n')}${lines.length > 40 ? `\n- … ${lines.length - 40} more lines` : ''}`;
      // Show code gives the prototype's own markup and classes, the thing a builder copies, not the frame around it.
      const markup = o.html.replace(/\s+data-ds-[a-z-]+(="[^"]*")?/g, '').replace(/<!--[\s\S]*?-->/g, '')
        + (o.targets?.length ? `\n\n<!-- It jumps to this element elsewhere on the page: -->\n${o.targets.map((t) => t.replace(/\s+data-ds-[a-z-]+(="[^"]*")?/g, '')).join('\n')}` : '');
      const params = { design: { prototype: `${o.file}#${o.state}`, size: `${o.w}x${o.h}`, viewport: o.vw, ...(o.props ? { props: o.props } : {}) },
        docs: { description: { story: [o.caption, said].filter(Boolean).join('\n\n') }, source: { language: 'html', code: `<!-- From ${o.file}#${o.state}. Prototype markup: build the real component to the story contract, with these classes' styles. -->\n${markup.length > 20000 ? markup.slice(0, 20000) + '\n<!-- … cut at 20,000 characters -->' : markup}` } } };
      if (o.vw < 768) params.viewport = { defaultViewport: 'ds390' };
      return { name: o.story, label: o.caption, args: { sample: i, ...propArgs(o) }, params };
    });
    rest.forEach((o, j) => {
      const own = stories[p.out.indexOf(o)];
      stories.push({ name: `${o.story}AtRest`, label: `At rest (before ${own.label.split(/[:(]/)[0].trim().toLowerCase()})`, args: { ...own.args, sample: p.out.length + j },
        params: { ...own.params, design: { ...own.params.design, state: 'at rest' }, docs: { ...own.params.docs, description: { story: `At rest: what a person sees before focusing it with the keyboard${o.text.trim() ? ' (nothing, for a thing that shows only on focus)' : ''}. Click inside the frame and press Tab to see the focused state.` } } } });
    });
    const argTypes = Object.fromEntries([
      ['sample', { table: { disable: true }, control: false }],
      ...propDefs.map(([k, v]) => [k, Array.isArray(v)
        ? { control: v.length <= 4 ? 'inline-radio' : 'select', options: v, description: `Drawn: ${[...new Set(p.out.map((o) => propArgs(o)[k]))].join(', ')}` }
        : v === 'boolean' ? { control: 'boolean' } : { control: 'text', description: 'Words: type to see them in the sample' }]),
    ]);
    const pick = `const MATCH = ${JSON.stringify(matchKeys)};\nconst pick = (args) => { const own = FRAMES[args.sample] || FRAMES[0]; const fits = (f) => MATCH.every((k) => f.props[k] === args[k]); const hit = fits(own) ? own : FRAMES.find(fits); return { f: hit || own, missing: !hit }; };\nconst TEXT = ${JSON.stringify(propDefs.filter(([, v]) => v === 'text').map(([k]) => k))};\nconst swap = (doc, f, args) => { for (const k of TEXT) { const from = f.props[k], to = args[k]; if (!from || to === undefined || to === from) continue; const w = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) if (n.nodeValue.includes(from)) n.nodeValue = n.nodeValue.split(from).join(to); } };\nconst GAP = (args) => 'No prototype draws ' + MATCH.map((k) => k + ': ' + args[k]).join(', ') + '. Showing the closest drawn sample. Draw it in the prototype if the product needs it.';\n`;
    const render = renderer === 'react'
      ? `import { createElement } from 'react';\n${pick}const frame = (args) => { const { f, missing } = pick(args); return createElement('div', { style: { width: 'fit-content' } }, missing ? createElement('p', { role: 'note', style: { font: '13px/1.4 system-ui', margin: '0 0 8px', padding: '6px 10px', background: '#fff4d6', borderRadius: 6 } }, GAP(args)) : null, createElement('div', { style: { width: f.w, maxWidth: 'none', height: f.h, overflow: 'hidden' } }, createElement('iframe', { title: 'Prototype reference', srcDoc: f.doc, onLoad: (e) => swap(e.target.contentDocument, f, args), style: { width: f.vw, minWidth: f.vw, maxWidth: 'none', height: f.vh, border: 0, display: 'block' } }))); };\n`
      : `${pick}const frame = (args) => { const { f, missing } = pick(args); const wrap = document.createElement('div'); wrap.style.width = 'fit-content'; if (missing) { const n = document.createElement('p'); n.setAttribute('role', 'note'); n.style.cssText = 'font:13px/1.4 system-ui;margin:0 0 8px;padding:6px 10px;background:#fff4d6;border-radius:6px'; n.textContent = GAP(args); wrap.appendChild(n); } const d = document.createElement('div'); d.style.cssText = \`width:\${f.w}px;max-width:none;height:\${f.h}px;overflow:hidden\`; const fr = document.createElement('iframe'); fr.title = 'Prototype reference'; fr.srcdoc = f.doc; fr.addEventListener('load', () => swap(fr.contentDocument, f, args)); fr.style.cssText = \`width:\${f.vw}px;min-width:\${f.vw}px;max-width:none;height:\${f.vh}px;border:0;display:block\`; d.appendChild(fr); wrap.appendChild(d); return wrap; };\n`;
    const src = `// Generated by prototype-to-design-system from the prototypes. Do not edit: run build again.\nconst FRAMES = ${JSON.stringify(frames)};\n${render}\n`
      // Storybook reads title, tags and name statically: plain keys and string literals only.
      + `export default {\n  title: ${JSON.stringify(title)},\n  tags: ['autodocs', 'reference'],\n  render: frame,\n  // Only the props from patterns.json are controls; which sample to show is internal.\n  argTypes: ${JSON.stringify(argTypes)},\n  parameters: ${JSON.stringify({ layout: 'padded', ...(propDefs.length ? {} : { controls: { disable: true } }), docs: { description: { component: desc } } }).replace(/}}$/, propDefs.length ? '}}' : ', components: { Controls: () => null }}}')},\n};\n\n`
      + stories.map((s) => `export const ${s.name} = {\n  name: ${JSON.stringify(s.label.split(/[:(]/)[0].trim().slice(0, 60))},\n  args: ${JSON.stringify(s.args)},\n  parameters: ${JSON.stringify(s.params)},\n};\n`).join('\n');
    const file = path.join(dir, slugFile(KIND_ROOT[p.kind] || 'Patterns'), slugFile(p.kind === 'pattern' || p.kind === 'screen' || !p.kind ? p.group : ''), `${slugFile(p.id)}.reference.stories.js`);
    write(file, src); files++;
    const c = comp.get(p.id);
    contract.push(`## ${sbTitle(p, false)}`, '', `*${p.kind || 'pattern'}.* ${desc}`, '');
    if (c.built.length) contract.push(`Built from: ${c.built.join(', ')}. Import them; don't restyle them here.`, '');
    if (c.props.length) contract.push(`Props: ${c.props.join('; ')}.`, '');
    contract.push('| Export | Shows | Args | Prototype | Size |', '| --- | --- | --- | --- | --- |',
      ...rest.map((o) => `| \`${o.story}AtRest\` | At rest, nothing focused; its \`play\` presses Tab and checks it shows | | \`${o.file}#${o.state}\` | ${o.w}×${o.h} |`),
      ...p.out.map((o) => `| \`${o.story}\` | ${o.caption.replace(/\|/g, '/')} | ${o.props ? Object.entries(o.props).map(([k, v]) => `\`${k}: ${v}\``).join(', ') : ''} | \`${o.file}#${o.state}\` | ${o.w}×${o.h}${o.vw < 768 ? ' (phone)' : ''} |`), '');
  }
  return { files, contract: contract.join('\n') };
}


// ---------- foundations: tokens, type, space and the guide, as Storybook pages ----------
// Mature systems open with their foundations. These are generated from tokens.css and the
// guide files, render with the real tokens and fonts (served at /design-reference), and are
// rebuilt on every build, so they can't drift from tokens.css.
function mdToHtml(md) {
  const inline = (t) => esc(t).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\*([^*]+)\*/g, '<i>$1</i>').replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1');
  const out = []; let list = null, table = null, code = null;
  const close = () => { if (list) { const items = out.pop(); out.push(`<${list}>${items}</${list}>`); list = null; } };
  for (const line of String(md).split('\n')) {
    if (code !== null) { if (/^```/.test(line)) { out.push(`<pre>${esc(code)}</pre>`); code = null; } else code += line + '\n'; continue; }
    if (/^```/.test(line)) { close(); code = ''; continue; }
    if (/^\|/.test(line)) { const cells = line.split('|').slice(1, -1).map((c) => c.trim()); if (cells.every((c) => /^:?-+:?$/.test(c))) continue;
      if (!table) { table = []; out.push(null); } table.push(cells); out[out.length - 1] = `<table>${table.map((r, i) => `<tr>${r.map((c) => i ? `<td>${inline(c)}</td>` : `<th>${inline(c)}</th>`).join('')}</tr>`).join('')}</table>`; continue; }
    table = null;
    const h = line.match(/^(#{1,4})\s+(.*)/); if (h) { close(); out.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`); continue; }
    const li = line.match(/^\s*(?:[-*]|\d+\.)\s+(.*)/);
    if (li) { const kind = /^\s*\d/.test(line) ? 'ol' : 'ul'; if (list !== kind) { close(); list = kind; out.push(''); } out[out.length - 1] += `<li>${inline(li[1])}</li>`; continue; }
    if (!line.trim()) { if (list) { const items = out.pop(); out.push(`<${list}>${items}</${list}>`); list = null; } continue; }
    if (list) { const items = out.pop(); out.push(`<${list}>${items}</${list}>`); list = null; }
    out.push(`<p>${inline(line)}</p>`);
  }
  if (list) { const items = out.pop(); out.push(`<${list}>${items}</${list}>`); }
  if (code !== null) out.push(`<pre>${esc(code)}</pre>`);
  return out.filter((x) => x !== null).join('\n');
}
function parseTokens(css) {
  const blocks = []; const re = /([^{}]+)\{([^{}]*)\}/g; let m;
  while ((m = re.exec(css))) { const sel = m[1].replace(/\/\*[\s\S]*?\*\//g, '').trim(); const decl = [...m[2].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((d) => ({ name: d[1], value: d[2].trim() }));
    if (decl.length) blocks.push({ sel, decl }); }
  return blocks;
}
// ---------- best guesses: the voice the prototypes write in, and a draft dark theme ----------
// The product's voice, measured from every screen sample's words. What the prototypes do
// consistently is the product's rule; the reference writing guide fills the rest.
function voiceOf(cfg) {
  const screens = cfg.patterns.filter((p) => p.kind === 'screen').flatMap((p) => p.out || []);
  if (!screens.length) return null;
  const strip = (h) => h.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/&#x27;|&#39;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&[a-z#0-9]+;/g, ' ').replace(/\s+/g, ' ').trim();
  const labels = new Map(), heads = new Map();
  for (const o of screens) {
    for (const m of o.html.matchAll(/<(button|a)\b[^>]*class="[^"]*\b(?:btn|button)[^"]*"[^>]*>([\s\S]*?)<\/\1>|<button\b[^>]*>([\s\S]*?)<\/button>/g)) { const t = strip(m[2] || m[3] || ''); if (t && t.split(' ').length <= 5 && /[a-z]/i.test(t)) labels.set(t, (labels.get(t) || 0) + 1); }
    for (const m of o.html.matchAll(/<h[1-3]\b[^>]*>([\s\S]*?)<\/h[1-3]>/g)) { const t = strip(m[1]); if (t) heads.set(t, (heads.get(t) || 0) + 1); }
  }
  const text = [...new Set(screens.map((o) => o.text))].join('\n');
  const sentences = [...new Set(text.split(/(?<=[.?!])\s+|\n+/).map((x) => x.trim()).filter((x) => x.split(/\s+/).length >= 4 && /[.?!]$/.test(x)))];
  const words = sentences.map((x) => x.split(/\s+/).length);
  const avg = words.length ? Math.round(words.reduce((a, b) => a + b, 0) / words.length * 10) / 10 : 0;
  const long = words.filter((w) => w > 20).length;
  const count = (re) => (text.match(re) || []).length;
  const title = [...labels.keys(), ...heads.keys()].filter((t) => t.split(' ').length >= 2 && t.split(' ').slice(1).filter((w) => w.length > 3).length >= 1 && t.split(' ').slice(1).filter((w) => w.length > 3).every((w) => /^[A-Z]/.test(w)));
  const verbs = new Map(); for (const [t, n] of labels) { const w = t.split(' ')[0]; verbs.set(w, (verbs.get(w) || 0) + n); }
  const fmt = (re) => [...new Set(text.match(re) || [])].slice(0, 4);
  return { screens: screens.length, sentences: sentences.length, avg, long, longest: sentences.filter((x) => x.split(/\s+/).length > 20).slice(0, 3),
    contractions: count(/\b\w+(?:n't|'re|'ll|'ve|'m)\b/gi), exclaim: count(/!/g), please: count(/\bplease\b/gi), sorry: count(/\bsorry\b/gi), emDash: count(/—/g),
    serial: count(/\w, \w+(?: \w+)?, (?:and|or) /g), noSerial: count(/\w, \w+(?: \w+)? (?:and|or) \w/g),
    titleCase: [...new Set(title)].slice(0, 8), labels: [...labels.entries()].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([t]) => t),
    verbs: [...verbs.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([w, n]) => `${w} (${n})`),
    dates: fmt(/\b(?:January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}(?:, \d{4})?/g),
    times: fmt(/\b\d{1,2}:\d{2} ?(?:AM|PM|am|pm)?/g), money: fmt(/[$€£]\d[\d,]*(?:\.\d{2})?/g), relative: fmt(/\b\d+ (?:minutes?|hours?|days?|weeks?) ago\b|\byesterday\b|\bjust now\b/gi) };
}
// Color math for contrast checks and the draft theme. Hex and rgb() only; other formats are skipped.
const rgbOf = (v) => { v = String(v).trim(); let m = v.match(/^#([0-9a-f]{3,8})$/i);
  if (m) { let h = m[1]; if (h.length <= 4) h = h.split('').map((c) => c + c).join(''); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); }
  m = v.match(/^rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)/i); return m ? [+m[1], +m[2], +m[3]] : null; };
const lum = ([r, g, b]) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return Math.round((x + 0.05) / (y + 0.05) * 10) / 10; };
const hex = (c) => '#' + c.map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => a.map((x, i) => x * t + b[i] * (1 - t));
const chroma = ([r, g, b]) => (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
// A draft dark theme from the evidence the prototypes already have: each color's own dark version
// (-on-dark, -on-ink, dark-*), tints rebuilt on the dark base, and the neutral ramp turned over.
function darkDraft(colorTokens, resolve) {
  const lit = new Map(); for (const t of colorTokens) { const c = rgbOf(resolve(t.value)); if (c) lit.set(t.name, c); }
  const isDarkVariant = (n) => /-on-(dark|ink)$|^--dark-/.test(n);
  const darkOf = (n) => [`${n}-on-dark`, `${n}-on-ink`, n.replace(/^--/, '--dark-'), n.replace(/-(text|strong)$/, '') + '-on-dark', n.replace(/-(text|strong)$/, '') + '-on-ink'].find((x) => x !== n && lit.has(x));
  const neutrals = [...lit.entries()].filter(([n, c]) => !isDarkVariant(n) && chroma(c) < 0.08 && !/scrim|shadow|overlay/.test(n)).sort((a, b) => lum(b[1]) - lum(a[1]));
  const darkest = neutrals.length ? neutrals[neutrals.length - 1][1] : [21, 23, 28], lightest = neutrals.length ? neutrals[0][1] : [255, 255, 255];
  // Dark surfaces step lighter as they rise: the page is the darkest neutral, a surface a little lighter.
  const role = (n) => /(^|-)(page|ground|background|bg)$/.test(n) ? 'page' : /(^|-)(surface|card|raised|elevated)(-alt)?$/.test(n) ? 'surface'
    : /(^|-)(text|fg|foreground|ink|action)(-|$)/.test(n) && !/tint|wash|panel/.test(n) ? 'text' : /(^|-)(border|line|divider)(-|$)/.test(n) ? 'line' : '';
  // With a semantic tier (tokens that point at other tokens), only the semantic tokens change; primitives stay put.
  const semantic = colorTokens.filter((t) => /^var\(--/.test(t.value.trim()));
  const targets = (semantic.length >= 4 ? semantic : colorTokens).filter((t) => lit.has(t.name) && !isDarkVariant(t.name));
  const prim = (t) => (t.value.match(/^var\((--[\w-]+)\)$/) || [])[1] || t.name;
  const rows = [];
  for (const t of targets) {
    const n = t.name, p = prim(t), c = lit.get(n), r = role(n), pair = darkOf(p) || darkOf(n); const tintOf = p.match(/^(--[\w-]+?)-(tint|wash|panel|bg|soft)$/);
    let d, from;
    if (r === 'page') { d = darkest; from = 'the darkest neutral'; }
    else if (r === 'surface') { d = mix(lightest, darkest, /alt/.test(n) ? 0.1 : 0.06); from = 'the dark page, one step lighter'; }
    else if (pair) { d = lit.get(pair); from = pair; }
    else if (tintOf && darkOf(tintOf[1])) { d = mix(lit.get(darkOf(tintOf[1])), darkest, 0.2); from = `20% of ${darkOf(tintOf[1])} on the dark page`; }
    else if (r === 'text') { d = lightest; from = 'the lightest neutral'; }
    else if (r === 'line') { d = mix(lightest, darkest, 0.18); from = 'a line on the dark page'; }
    else if (chroma(c) < 0.08) { const i = neutrals.findIndex(([m]) => m === p || m === n); d = i >= 0 ? neutrals[neutrals.length - 1 - i][1] : mix(lightest, darkest, 1 - lum(c)); from = 'the neutral ramp, turned over'; }
    else { d = mix(c, [255, 255, 255], 0.7); from = 'lightened 30% (no dark version drawn)'; }
    rows.push({ name: n, light: hex(c), dark: hex(d), from });
  }
  return rows;
}
function writeFoundations(out, meta, dir, renderer, cfg = { patterns: [] }) {
  const tokPath = path.join(out, 'tokens.css'); if (!fs.existsSync(tokPath)) return 0;
  const cssHref = (meta.storybookCss || '/design-reference').replace(/\/$/, '');
  const blocks = parseTokens(fs.readFileSync(tokPath, 'utf8'));
  const root = blocks.filter((b) => /:root|^html$/.test(b.sel)).flatMap((b) => b.decl);
  const modes = blocks.filter((b) => !/:root|^html$/.test(b.sel));
  const val = new Map(root.map((t) => [t.name, t.value]));
  const resolve = (v, n = 0) => { const r = v.match(/^var\((--[\w-]+)\)$/); return r && val.has(r[1]) && n < 8 ? resolve(val.get(r[1]), n + 1) : v; };
  const isColor = (v) => /^(#|rgb|hsl|oklch|oklab|lab\(|lch\(|color-mix|transparent|currentcolor)/i.test(resolve(v));
  const kindOf = (t) => { const n = t.name, v = resolve(t.value);
    if (/shadow/.test(n)) return 'Shadow'; if (/radius|round/.test(n)) return 'Radius and border'; if (/border|stroke|outline|ring/.test(n) && !isColor(t.value)) return 'Radius and border';
    if (/duration|ease|motion|transition|timing|delay/.test(n)) return 'Motion';
    if (isColor(t.value)) return 'Color';
    if (/font|family|weight|leading|line-height|tracking|letter|text|type|size-text|fs-/.test(n) || /sans-serif|serif|monospace|"/.test(v)) return 'Type';
    if (/space|gap|pad|margin|inset|gutter/.test(n)) return 'Space';
    return 'Size and layout'; };
  const by = {}; for (const t of root) (by[kindOf(t)] ||= []).push(t);
  const head = `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="${cssHref}/fonts.css"><link rel="stylesheet" href="${cssHref}/tokens.css"><style>
body{margin:0;padding:24px 28px;font:14px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;color:#15171c;background:#fff}h1{font-size:26px;margin:0 0 4px}h2{font-size:19px;margin:28px 0 8px}h3{font-size:16px;margin:20px 0 6px}p.lead{color:#454a55;margin:0 0 18px;max-width:760px}
table{border-collapse:collapse;width:100%;max-width:1100px}td,th{border-bottom:1px solid #e6e8e1;padding:8px 10px;text-align:left;vertical-align:middle}th{font-size:12px;color:#565b66;font-weight:600}
code{font:12px ui-monospace,monospace}.sw{width:64px;height:36px;border-radius:8px;border:1px solid rgba(0,0,0,.12)}.bar{height:14px;background:#15171c;border-radius:2px}.box{width:72px;height:48px;background:#f2f3ef;border:1px solid #15171c}
.spec{font-size:28px;line-height:1.2}.draft{background:#fff7e6;border:1px solid #f0c36d;border-radius:8px;padding:10px 12px;max-width:820px}pre{white-space:pre-wrap;font:12px ui-monospace,monospace;background:#fafaf8;border:1px solid #e6e8e1;border-radius:8px;padding:12px}.doc{max-width:820px}.doc table{max-width:none}
</style></head><body>`;
  const row = (t, cell) => `<tr><td>${cell}</td><td><code>${esc(t.name)}</code></td><td><code>${esc(t.value)}</code>${resolve(t.value) !== t.value ? ` → <code>${esc(resolve(t.value))}</code>` : ''}</td></tr>`;
  const table = (ts, cell) => `<table><tr><th>Sample</th><th>Token</th><th>Value</th></tr>${ts.map((t) => row(t, cell(t))).join('')}</table>`;
  const tierNote = (ts) => { const sem = ts.filter((t) => /^var\(/.test(t.value)); return sem.length ? `<h2>Semantic</h2><p class="lead">What a value is for. Components use these.</p>${table(sem, cellFor(ts))}<h2>Primitives</h2><p class="lead">The raw scale. Only tokens.css uses these.</p>${table(ts.filter((t) => !sem.includes(t)), cellFor(ts))}` : table(ts, cellFor(ts)); };
  let cellFor = () => () => '';
  const pages = [];
  const pageOf = (name, lead, inner, rows) => pages.push({ name, doc: `${head}<h1>${esc(name)}</h1><p class="lead">${lead}</p>${inner}</body></html>`, h: 160 + rows * 54 });
  if (by.Color) { cellFor = () => (t) => `<div class="sw" style="background:var(${t.name})"></div>`; pageOf('Color', 'Every color in tokens.css, swatched live from the tokens.', tierNote(by.Color), by.Color.length + 6); }
  if (by.Type) { cellFor = () => (t) => /family|font(?!-size|-weight)/.test(t.name) && !/size|weight/.test(t.name) ? `<span class="spec" style="font-family:var(${t.name})">Aa Bb Cc 0123</span>` : /weight/.test(t.name) ? `<span class="spec" style="font-weight:var(${t.name})">Aa Bb Cc</span>` : /size|text|fs/.test(t.name) && /px|rem|em|clamp/.test(resolve(t.value)) ? `<span style="font-size:var(${t.name});line-height:1.2">Aa Bb Cc 0123</span>` : ''; pageOf('Type', 'Families, sizes, weights and line heights, set in the real fonts.', tierNote(by.Type), by.Type.length + 6); }
  if (by.Space) { cellFor = () => (t) => `<div class="bar" style="width:var(${t.name})"></div>`; pageOf('Space', 'The spacing scale. Every gap, padding and margin in a component is one of these.', tierNote(by.Space), by.Space.length + 6); }
  if (by['Radius and border']) { cellFor = () => (t) => /radius|round/.test(t.name) ? `<div class="box" style="border-radius:var(${t.name})"></div>` : `<div class="box" style="border-width:var(${t.name})"></div>`; pageOf('Radius and border', 'Corner radii and border widths.', tierNote(by['Radius and border']), by['Radius and border'].length + 6); }
  if (by.Shadow) { cellFor = () => (t) => `<div class="box" style="background:#fff;border:0;box-shadow:var(${t.name})"></div>`; pageOf('Shadow', 'Shadows in use.', tierNote(by.Shadow), by.Shadow.length + 6); }
  if (by.Motion) { cellFor = () => () => ''; pageOf('Motion', 'Durations and easing.', tierNote(by.Motion), by.Motion.length + 6); }
  if (by['Size and layout']) { cellFor = () => () => ''; pageOf('Size and layout', 'Control heights, widths and layout values.', tierNote(by['Size and layout']), by['Size and layout'].length + 6); }
  if (modes.length) pageOf('Themes and modes', 'Token values that change under a selector, such as a dark theme or a compact density.', modes.map((b) => `<h2><code>${esc(b.sel)}</code></h2><table><tr><th>Token</th><th>Value</th></tr>${b.decl.map((d) => `<tr><td><code>${esc(d.name)}</code></td><td><code>${esc(d.value)}</code></td></tr>`).join('')}</table>`).join(''), modes.reduce((a, b) => a + b.decl.length + 3, 0));
  for (const [file, name, lead] of [['README.md', 'Overview', 'What this design system holds, the order of authority and how to use it.'], ['DESIGN-SYSTEM.md', 'Rules of the look', 'Each rule with the count from the prototypes behind it.'], ['RUBRIC.md', 'Rubric', 'How a component is judged before it ships.'], ['DECISIONS.md', 'Decisions', 'Every new thing, merge and exception, dated.']]) {
    const f = path.join(out, file); if (!fs.existsSync(f)) continue; const md = fs.readFileSync(f, 'utf8');
    pages.push({ name, doc: `${head}<div class="doc"><p class="lead">${lead}</p>${mdToHtml(md)}</div></body></html>`, h: 200 + md.split('\n').length * 26 });
  }
  // Best guesses for what prototypes can't show, each marked as a draft until the build owner agrees.
  const own = (f) => fs.existsSync(path.join(out, f)) ? fs.readFileSync(path.join(out, f), 'utf8') : '';
  const draftNote = (what, file) => `<p class="draft"><b>Draft.</b> ${what} Agree it with the build owner, then save it as <code>design/system/${file}</code>; that file replaces this page.</p>`;
  const docPage = (name, lead, html, lines) => pages.push({ name, doc: `${head}<div class="doc"><h1>${esc(name)}</h1><p class="lead">${lead}</p>${html}</div></body></html>`, h: 220 + lines * 26 });
  const principles = own('PRINCIPLES.md') || refText('principles.md');
  if (principles) docPage('Principles', 'What every screen and component is judged against.', (own('PRINCIPLES.md') ? '' : draftNote('These are the skill\'s default principles and usability checks, from openly licensed design systems.', 'PRINCIPLES.md')) + mdToHtml(principles), principles.split('\n').length);
  const v = voiceOf(cfg); const contentRef = refText('content.md');
  if (v || own('CONTENT.md')) {
    const verdict = (ok, yes, no) => ok ? yes : no;
    const measured = v ? [
      ['Sentences', `${v.sentences} sentences on ${v.screens} screens; ${v.avg} words on average; ${v.long} over 20 words`, verdict(v.avg <= 16 && v.long <= v.sentences * 0.1, 'Keep: short sentences.', 'Shorten: aim for under 20 words.')],
      ['Contractions', `${v.contractions}`, verdict(v.contractions > 0, 'Keep: contractions read as human.', 'Decide: the prototypes avoid contractions.')],
      ['Exclamation marks', `${v.exclaim}`, verdict(v.exclaim === 0, 'Keep: none.', 'Remove them.')],
      ['"Please" and "sorry"', `${v.please} and ${v.sorry}`, verdict(v.please + v.sorry === 0, 'Keep: direct, no apology.', 'Use only when the product truly failed someone.')],
      ['Em dashes', `${v.emDash}`, verdict(v.emDash === 0, 'Keep: none.', 'Decide whether to allow them.')],
      ['Serial comma', `${v.serial} with, ${v.noSerial} without`, v.serial >= v.noSerial ? 'Rule: use the serial comma.' : 'Rule: no serial comma.'],
      ['Title Case labels', v.titleCase.length ? v.titleCase.map(esc).join('; ') : 'none found', verdict(!v.titleCase.length, 'Keep: sentence case.', 'Check these: sentence case is the default (proper nouns excepted).')],
      ['Button verbs', v.verbs.map(esc).join(', '), 'Rule: buttons start with a verb.'],
      ['Dates', v.dates.map(esc).join('; ') || 'none', v.dates.length ? `Rule: "${esc(v.dates[0])}" style.` : ''],
      ['Times', v.times.map(esc).join('; ') || 'none', v.times.length ? `Rule: "${esc(v.times[0])}" style.` : ''],
      ['Money', v.money.map(esc).join('; ') || 'none', v.money.length ? `Rule: "${esc(v.money[0])}" style.` : ''],
      ['Relative time', v.relative.map(esc).join('; ') || 'none', ''],
    ] : [];
    const table = measured.length ? `<h2>How the prototypes write</h2><p class="lead">Measured from the words of every screen. Where the prototypes are consistent, that is the product's rule.</p><table><tr><th>What</th><th>Found</th><th>Rule</th></tr>${measured.map((r) => `<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join('')}</table>${v.longest.length ? `<h3>Longest sentences</h3><ul>${v.longest.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}<h3>Button and action labels in use</h3><p>${v.labels.map(esc).join(' · ')}</p>` : '';
    const md = own('CONTENT.md');
    if (!md && v) write(path.join(out, 'CONTENT.draft.md'), `# Content (draft)\n\nMeasured from the prototypes by build; agree it with the build owner and save as CONTENT.md.\n\n| What | Found | Rule |\n| --- | --- | --- |\n${measured.map((r) => `| ${r[0]} | ${r[1].replace(/\|/g, '/')} | ${r[2]} |`).join('\n')}\n\nButton and action labels: ${v.labels.join(' · ')}\n`);
    docPage('Content', 'How the product writes: measured from the prototypes, then the writing guide.', (md ? mdToHtml(md) : draftNote('The measurements are the product\'s own; the guide below them is the skill\'s default writing guide.', 'CONTENT.md') + table + (contentRef ? `<h2>Writing guide</h2>${mdToHtml(contentRef.replace(/^# .*\n/, ''))}` : '')), 60 + (md || contentRef).split('\n').length + measured.length * 2);
  }
  if (!modes.length && by.Color) {
    const rows = darkDraft(by.Color, resolve);
    if (rows.length) {
      write(path.join(out, 'themes.draft.css'), `/* Draft dark theme, generated by build from the dark versions the prototypes already draw.\n   Not agreed yet: review it with the build owner, then move the values into tokens.css. */\n[data-theme="dark"] {\n${rows.map((r) => `  ${r.name}: ${r.dark}; /* ${r.from} */`).join('\n')}\n}\n`);
      const get = (re, list) => list.find((r) => re.test(r.name));
      const bgs = ['ground', 'page', 'bg', 'background', 'surface', 'raised'].map((k) => get(new RegExp(`^--(color-)?${k}$`), rows)).filter(Boolean);
      const fgs = rows.filter((r) => /^--(color-)?(text|ink|fg|foreground)(-|$)/.test(r.name) && !/tint|wash|panel/.test(r.name));
      const checks = bgs.flatMap((b) => fgs.map((f) => ({ f: f.name, b: b.name, l: contrast(rgbOf(f.light), rgbOf(b.light)), d: contrast(rgbOf(f.dark), rgbOf(b.dark)) }))).filter((c) => c.f !== c.b);
      const mark = (x) => x >= 4.5 ? `${x} ✓` : x >= 3 ? `${x} large text only` : `<b>${x} ✗</b>`;
      docPage('Themes and modes', 'Token values that change under a selector. The prototypes draw only a light theme, so this is a draft dark theme.',
        draftNote('Built from the dark versions of colors the prototypes already use (tokens ending -on-dark or -on-ink, and dark-*), tints rebuilt on the dark base, and the neutral ramp turned over. Written to themes.draft.css.', 'tokens.css as a [data-theme="dark"] block')
        + `<h2>Light and dark</h2><table><tr><th>Token</th><th>Light</th><th>Dark (draft)</th><th>From</th></tr>${rows.map((r) => `<tr><td><code>${esc(r.name)}</code></td><td><div class="sw" style="background:${r.light}"></div></td><td><div class="sw" style="background:${r.dark}"></div></td><td>${esc(r.from)}</td></tr>`).join('')}</table>`
        + (checks.length ? `<h2>Contrast</h2><p class="lead">Text tokens on page tokens, WCAG 2.2: 4.5 for body text, 3 for large text.</p><table><tr><th>Text</th><th>On</th><th>Light</th><th>Dark (draft)</th></tr>${checks.map((c) => `<tr><td><code>${esc(c.f)}</code></td><td><code>${esc(c.b)}</code></td><td>${mark(c.l)}</td><td>${mark(c.d)}</td></tr>`).join('')}</table>` : ''),
        rows.length * 2.2 + checks.length * 1.6 + 12);
    }
  }
  const gov = own('GOVERNANCE.md') || refText('governance.md');
  if (gov) docPage('Governance', 'How a thing is proposed, changed, versioned and retired.', (own('GOVERNANCE.md') ? '' : draftNote('This is the skill\'s default model, adapted from USWDS and Primer.', 'GOVERNANCE.md')) + mdToHtml(gov), gov.split('\n').length);
  const attrib = refText('ATTRIBUTION.md');
  if (attrib && (principles || contentRef || gov)) docPage('Sources', 'Where the default guidance comes from, and its licenses.', mdToHtml(attrib), attrib.split('\n').length);
  const render = renderer === 'react'
    ? `import { createElement } from 'react';\nconst frame = ({ doc, h }) => createElement('iframe', { title: 'Foundations', srcDoc: doc, style: { width: '100%', minWidth: 900, height: h, border: 0, display: 'block' } });\n`
    : `const frame = ({ doc, h }) => { const f = document.createElement('iframe'); f.title = 'Foundations'; f.srcdoc = doc; f.style.cssText = \`width:100%;min-width:900px;height:\${h}px;border:0;display:block\`; return f; };\n`;
  fs.rmSync(path.join(dir, 'foundations'), { recursive: true, force: true });
  pages.forEach((pg, i) => {
    write(path.join(dir, 'foundations', `${nn(i)}-${slugFile(pg.name)}.stories.js`), `// Generated by prototype-to-design-system from tokens.css and the guide. Do not edit: run build again.\n${render}\nexport default {\n  title: ${JSON.stringify('Foundations/' + pg.name)},\n  render: frame,\n  argTypes: ${JSON.stringify({ doc: { table: { disable: true }, control: false }, h: { table: { disable: true }, control: false } })},\n  parameters: ${JSON.stringify({ layout: 'fullscreen', controls: { disable: true }, actions: { disable: true }, interactions: { disable: true } })},\n};\n\nexport const Page = {\n  name: ${JSON.stringify(pg.name)},\n  args: ${JSON.stringify({ doc: pg.doc, h: Math.min(pg.h, 20000) })},\n};\n`);
  });
  return pages.length;
}

// ---------- compare: real stories against the prototype ----------
async function compare(url, work, flags) {
  const cfg = JSON.parse(fs.readFileSync(path.join(work, 'extracted.json'), 'utf8'));
  const prefix = flags.prefix || 'Patterns';
  const reference = prefix === 'Reference';
  const threshold = flags.threshold ?? 0.02;
  const base = url.replace(/\/$/, '');
  const index = await (await fetch(base + '/index.json')).json().catch(() => null);
  const entries = index ? Object.values(index.entries || index.stories || {}) : [];
  const b = await browser();
  const page = await b.newPage({ viewport: DESKTOP });
  const diffPage = await b.newPage();
  const outDir = path.join(work, 'compare');
  fs.mkdirSync(outDir, { recursive: true });
  const rows = [];
  for (const p of cfg.patterns) for (const o of p.out) {
    const title = sbTitle(p, reference);
    const id = storyId(title, o.story);
    const row = { pattern: p.name, story: o.story, id, status: '', detail: '' };
    rows.push(row);
    if (entries.length && !entries.some((e) => e.id === id)) { row.status = 'missing'; row.detail = `no story "${title}" → ${o.story}`; continue; }
    await page.setViewportSize(o.vw < 768 ? PHONE : DESKTOP);
    await page.goto(`${base}/iframe.html?id=${id}&viewMode=story`);
    const rootSel = (await page.$('#storybook-root')) ? '#storybook-root' : '#root';
    try { await page.waitForSelector(`${rootSel} > *`, { timeout: 10000 }); } catch { row.status = 'blank'; row.detail = 'the story rendered nothing'; continue; }
    // Wait for the page's fonts and for every frame in the story (reference stories render in one) to load its CSS and fonts.
    await page.evaluate(async () => {
      const ready = async (doc) => { if (doc.fonts) { await doc.fonts.ready; await Promise.all([...doc.fonts].map((f) => f.status === 'unloaded' ? f.load().catch(() => {}) : f.loaded.catch(() => {}))); } };
      await ready(document);
      for (const f of document.querySelectorAll('iframe')) {
        if (!f.contentDocument || f.contentDocument.readyState !== 'complete') await new Promise((ok) => { f.addEventListener('load', ok, { once: true }); setTimeout(ok, 5000); });
        if (f.contentDocument) await ready(f.contentDocument);
      }
    });
    await page.waitForTimeout(300);
    const el = await page.$(`${rootSel} > *`);
    // The words: the story's text (including any frame inside it) against the prototype's.
    const words = await page.evaluate((sel) => { const el = document.querySelector(sel); const parts = [el.innerText];
      for (const f of el.querySelectorAll('iframe')) try { parts.push(f.contentDocument.body.innerText); } catch {}
      return parts.join(' '); }, `${rootSel} > *`);
    // Layout decides line breaks, so the check ignores whitespace.
    const norm = (t) => t.replace(/\s+/g, ' ').trim();
    const want = norm(o.text), got = norm(words);
    const wordsOk = got.replace(/\s+/g, '').includes(want.replace(/\s+/g, ''));
    let wordsNote = '';
    if (!wordsOk) { const a = want.split(' '), b2 = got.split(' '); let i = 0; while (i < a.length && a[i] === b2[i]) i++;
      wordsNote = `words differ at "${a.slice(Math.max(0, i - 2), i + 4).join(' ')}" (story: "${b2.slice(Math.max(0, i - 2), i + 4).join(' ')}")`; }
    const realPng = path.join(outDir, `${p.id}--${o.story}.real.png`);
    await el.screenshot({ path: realPng, animations: 'disabled' });
    const refB64 = fs.readFileSync(path.join(work, o.shot)).toString('base64');
    const realB64 = fs.readFileSync(realPng).toString('base64');
    const r = await diffPage.evaluate(async ([a, c]) => {
      const load = (s) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = 'data:image/png;base64,' + s; });
      const [A, B] = await Promise.all([load(a), load(c)]);
      const w = Math.max(A.width, B.width), h = Math.max(A.height, B.height);
      // A slight blur hides sub-pixel text rendering; changed colors, sizes and layout still show.
      const draw = (img, sx = 0, sy = 0) => { const cv = new OffscreenCanvas(w, h); const x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.filter = 'blur(1px)'; x.drawImage(img, sx, sy); return x.getImageData(0, 0, w, h).data; };
      const da = draw(A); let db = draw(B); const out = new OffscreenCanvas(w, h); const ox = out.getContext('2d'); const od = ox.createImageData(w, h);
      // A pixel differs only if no pixel within 1 px of it in the other image is close:
      // forgives sub-pixel rounding and anti-aliasing, still catches changed words or colors.
      const near = (p, q, x, y) => { const i = (y * w + x) * 4;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const j = (yy * w + xx) * 4; if (Math.abs(p[i] - q[j]) + Math.abs(p[i + 1] - q[j + 1]) + Math.abs(p[i + 2] - q[j + 2]) <= 48) return true; }
        return false; };
      // Margins can move the whole sample a few pixels: find the best shift first (up to 4 px).
      const shifted = (sx, sy) => draw(B, sx, sy);
      let best = { sx: 0, sy: 0, n: Infinity };
      for (let sy = -4; sy <= 4; sy++) for (let sx = -4; sx <= 4; sx++) { const t = shifted(sx, sy); let n = 0;
        for (let i = 0; i < da.length; i += 12) n += (Math.abs(da[i] - t[i]) + Math.abs(da[i + 1] - t[i + 1]) + Math.abs(da[i + 2] - t[i + 2])) > 48;
        if (n < best.n) best = { sx, sy, n }; }
      db = shifted(best.sx, best.sy);
      let bad = 0;
      for (let i = 0; i < da.length; i += 4) {
        const x = (i / 4) % w, y = Math.floor(i / 4 / w);
        const edge = x === 0 || y === 0 || x === w - 1 || y === h - 1;
        const off = !edge && (!near(da, db, x, y) || !near(db, da, x, y)); if (off) bad++;
        od.data[i] = off ? 230 : da[i] * 0.3 + 178; od.data[i + 1] = off ? 40 : da[i + 1] * 0.3 + 178; od.data[i + 2] = off ? 40 : da[i + 2] * 0.3 + 178; od.data[i + 3] = 255;
      }
      ox.putImageData(od, 0, 0);
      const blob = await out.convertToBlob(); const buf = new Uint8Array(await blob.arrayBuffer());
      let s = ''; for (const x of buf) s += String.fromCharCode(x);
      return { ref: [A.width, A.height], real: [B.width, B.height], ratio: bad / Math.max(w * h, 2500), shift: [best.sx, best.sy], diff: btoa(s) };
    }, [refB64, realB64]);
    fs.writeFileSync(path.join(outDir, `${p.id}--${o.story}.diff.png`), Buffer.from(r.diff, 'base64'));
    const sizeOff = Math.abs(r.ref[0] - r.real[0]) > 2 || Math.abs(r.ref[1] - r.real[1]) > 2;
    row.status = !sizeOff && r.ratio <= threshold && wordsOk ? 'match' : 'differs';
    row.detail = `${(r.ratio * 100).toFixed(1)}% of pixels differ; prototype ${r.ref.join('×')}, story ${r.real.join('×')}${r.shift[0] || r.shift[1] ? `; story offset ${r.shift.join(', ')} px` : ''}${wordsNote ? '; ' + wordsNote : ''}`;
  }
  await b.close();
  // Every real title has a docs page (tags: ['autodocs']), where its use, rules, props and accessibility notes live.
  if (!reference && entries.length) for (const p of cfg.patterns) { const t = sbTitle(p, false);
    if (entries.some((e) => e.title === t) && !entries.some((e) => e.title === t && e.type === 'docs')) rows.push({ pattern: p.name, story: '(docs)', status: 'no docs', detail: `"${t}" has no docs page: add tags: ['autodocs'] and its description` }); }
  const n = (s) => rows.filter((r) => r.status === s).length;
  const report = [`# Storybook against the prototypes`, '', `${url}, prefix "${prefix}", threshold ${(threshold * 100).toFixed(0)}%.`, '',
    `${n('match')} match, ${n('differs')} differ, ${n('missing')} missing, ${n('blank')} blank${n('no docs') ? `, ${n('no docs')} without a docs page` : ''}, of ${rows.length}.`, '',
    '| Pattern | Story | Result | Detail |', '| --- | --- | --- | --- |', ...rows.map((r) => `| ${r.pattern} | \`${r.story}\` | ${r.status} | ${r.detail} |`), '',
    'Diff images (red = different) are in this folder, next to each story\'s screenshot.'].join('\n');
  write(path.join(outDir, 'REPORT.md'), report);
  console.log(report.split('\n').slice(0, 5).join('\n') + `\nFull report: ${path.join(outDir, 'REPORT.md')}`);
  if (n('match') < rows.length) process.exitCode = 1;
}

// ---------- candidates: a ranked list and a draft patterns.json ----------
// Seeds the hardest authoring step. Every guess here is a starting point: read the
// screenshots, merge, split, rename and caption before using it.
function candidates(work, flags) {
  const inv = JSON.parse(fs.readFileSync(path.join(work, 'inventory.json'), 'utf8'));
  const states = JSON.parse(fs.readFileSync(path.join(work, 'states.json'), 'utf8'));
  const phone = new Set(states.filter((s) => s.width && s.width < 768).map((s) => `${s.file}#${s.state}`));
  // A layout is a frame: the outermost container of a page skeleton. Inner skeleton blocks
  // (a button, a card) are components or patterns, not layouts.
  const layoutCls = new Set(states.map((s) => ((s.skeleton || '').match(/\.[\w-]+/) || [''])[0].slice(1)).filter(Boolean));
  const overlayCls = new Set(states.flatMap((s) => s.overlays || []).map((c) => c.slice(1)));
  const controlCls = new Set(inv.controls.map((c) => (c.cls || '').trim().split(/\s+/)[0].split('__')[0]).filter(Boolean));
  const kindOf = (b) => {
    if (layoutCls.has(b.block) && b.states >= 2) return 'layout';
    if (overlayCls.has(b.block) || controlCls.has(b.block)) return 'component';
    if (b.states >= 2 && b.avgDescendants >= 3) return 'pattern';
    if (b.states >= 3 && b.n / b.states >= 2) return 'component';
    return null;
  };
  const human = (b) => b.replace(/^[a-z]{2,3}-/, '').replace(/[-_]+/g, ' ').replace(/^./, (c) => c.toUpperCase());
  const area = (file) => human(file.replace(/\.html?$/, ''));
  const filesOf = (b) => new Set(b.seenIn.map((x) => x.split('#')[0]));
  const nFiles = new Set(states.map((s) => s.file)).size;
  // The frame: blocks drawn on most screens across several prototypes (a sidebar, an account
  // menu, a phone dock). They belong to the app shell, not to the first prototype they appear in.
  const isFrame = (b) => filesOf(b).size >= Math.min(3, nFiles) && b.states >= states.length * 0.3;
  const groupOf = (kind, b) => kind === 'component' ? 'Components' : kind === 'layout' ? 'Layouts' : isFrame(b) ? 'App shell' : area(b.seenIn[0].split('#')[0]);
  let rows = inv.blocks.map((b) => ({ ...b, kind: kindOf(b), parts: [] })).filter((b) => b.kind);
  // Fold parts into their block: .tile-name belongs to .tile (dialogs and controls stay their own).
  const byName = new Map(rows.map((b) => [b.block, b]));
  rows = rows.filter((b) => {
    if (overlayCls.has(b.block)) return true;
    for (let i = b.block.lastIndexOf('-'); i > 0; i = b.block.lastIndexOf('-', i - 1)) {
      const parent = byName.get(b.block.slice(0, i)); if (parent && parent !== b) { parent.parts.push(b.block); return false; } }
    return true; });
  const order = { component: 0, pattern: 1, layout: 2 };
  rows.sort((a, b) => order[a.kind] - order[b.kind] || b.states - a.states || b.n - a.n);
  // Story names say what a sample shows. The draft can't know that, so it numbers them and the
  // captions say TODO; never the name of the state a sample was cut from.
  const neutral = (taken, ph) => { let n = ph ? 'Phone' : 'Default', i = 2; while (taken.has(n)) n = (ph ? 'Phone' : 'Default') + i++; taken.add(n); return n; };
  const things = rows.map((b) => {
    const picks = []; for (const st of b.seenIn) { if (picks.length >= 3) break; if (!picks.some((x) => phone.has(x) === phone.has(st) && x.split('#')[0] === st.split('#')[0])) picks.push(st); }
    const taken = new Set();
    const ty = guessType(b.block, human(b.block));
    return { id: b.block, ...(b.kind === 'component' || b.kind === 'layout' ? {} : { group: groupOf(b.kind, b) }), kind: b.kind, name: human(b.block), ...(ty ? { type: ty } : {}), use: 'TODO', rules: '',
      ...(b.kind === 'component' ? { a11y: 'TODO: role, accessible name, keyboard and focus' } : {}),
      samples: picks.map((st) => { const [file, state] = st.split('#');
        return { file, state, selector: `.${b.block}`, nth: 0, caption: `TODO: what this shows (${state})`, story: neutral(taken, phone.has(st)) }; }) };
  });
  // Frames: the outermost container of each page skeleton. The one shared by the most prototypes
  // is the app shell; others (the website, the sign-in page) are frames of their own. Each is a layout.
  const top = (s) => ((s.skeleton || '').match(/\.[\w-]+/) || [''])[0].slice(1);
  const frames = {}; for (const s of states) { const t = top(s); if (t) ((frames[t] ||= { files: new Set(), states: [] }).files.add(s.file), frames[t].states.push(s)); }
  const ranked = Object.entries(frames).sort((a, b) => b[1].files.size - a[1].files.size || b[1].states.length - a[1].states.length);
  const frameId = new Map();
  ranked.forEach(([cls, f], i) => {
    const id = i === 0 ? 'app-shell' : `frame-${cls}`.toLowerCase().replace(/[^a-z0-9-]+/g, '-'); frameId.set(cls, id);
    const d = f.states.find((s) => !(s.width && s.width < 768)), ph = f.states.find((s) => s.width && s.width < 768);
    const old = things.find((t) => t.id === cls); if (old) things.splice(things.indexOf(old), 1);
    let fname = i === 0 ? 'App shell' : `${human(cls)} frame`;
    if (things.some((t) => t.kind === 'layout' && t.name === fname)) fname = `${area([...f.files][0])} ${fname.toLowerCase()}`;
    things.push({ id, kind: 'layout', name: fname, type: 'page-frame', use: i === 0 ? `TODO: the frame every signed-in screen sits in (seen in ${f.files.size} prototypes): what it holds and its slot for the page` : 'TODO: which screens sit in this frame',
      rules: 'TODO', parts: rows.filter((r) => isFrame(r) && r.kind !== 'layout').map((r) => r.block).filter(() => i === 0),
      samples: [d, ph].filter(Boolean).map((s) => ({ file: s.file, state: s.state, selector: `.${cls}`, nth: 0, caption: `TODO: the frame with its page area (${s.state})`, story: s.width && s.width < 768 ? 'Phone' : 'Default' })) });
  });
  // Screens: every screen the prototypes draw, whole, in its frame. What each finished page is checked against.
  for (const sc of screensOf(states)) {
    const same = (x) => x.file === sc.file && (x.screen || x.state) === sc.screen && isPhone(x) === sc.phone;
    const s = states.find((x) => same(x) && x.state.replace(/-phone$/, '') === sc.screen.replace(/-phone$/, '')) || states.find(same);
    const t = top(s);
    const tail = sc.phone && !/-phone$/.test(sc.screen) ? '-phone' : '';
    things.push({ id: `screen-${sc.file.replace(/\.html?$/, '')}-${sc.screen}${tail}`.toLowerCase().replace(/[^a-z0-9-]+/g, '-'), group: area(sc.file), kind: 'screen', name: human(sc.screen + tail), use: `The ${sc.screen} screen, whole${sc.phone ? ', at 390 px' : ''}.`, rules: '',
      parts: t && frameId.get(t) ? [frameId.get(t)] : [],
      samples: [{ file: s.file, state: s.state, selector: ':scope', nth: 0, caption: s.label || s.state, story: pascalOf(s.state) || 'Default' }] });
  }
  const draft = { title: flags.title || 'Patterns', root: states[0]?.root || '', intro: '', notInScope: '', excluded: [], draft: true, patterns: things };
  write(path.join(work, 'patterns.draft.json'), draft);
  const cut = (t, n) => (t || '').replace(/\|/g, '/').slice(0, n);
  const md = ['# Pattern candidates', '',
    `${rows.length} of ${inv.blocks.length} class blocks proposed (parts such as \`.x-name\` are folded into \`.x\`): ${['component', 'pattern', 'layout'].map((k) => `${rows.filter((r) => r.kind === k).length} ${k}s`).join(', ')}. The other ${inv.blocks.length - rows.length} appear in one state only, or are small parts of a larger block.`,
    'The kind is a guess from size, spread and structure. `patterns.draft.json` has every candidate with up to 3 samples (desktop and phone, across files): merge, split, drop, name and caption them against the screenshots, then save it as `patterns.json`.', '',
    '| Block | Kind | States | Uses | Avg size | Descendants | Parts | Text | Seen in |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    ...rows.map((b) => `| \`.${b.block}\` | ${b.kind} | ${b.states} | ${b.n} | ${b.avgSize} | ${b.avgDescendants} | ${cut(b.parts.map((x) => x.slice(b.block.length)).join(' '), 50)} | ${cut(b.text, 40)} | ${cut(b.seenIn.slice(0, 2).join(', '), 70)} |`)];
  write(path.join(work, 'CANDIDATES.md'), md.join('\n'));
  console.log(md.slice(0, 3).join('\n') + `\nWrote ${path.join(work, 'CANDIDATES.md')} and ${path.join(work, 'patterns.draft.json')}.`);
}

// ---------- main ----------
// ── library and publish: file everything into the Obvious project library ──
// library  gathers what a person browses (the guide, each prototype, the patterns as
//          pictures, the brand assets, the screens, the checks) into <work>/library/,
//          one file per artifact, with library.json naming each one's folder, name and kind.
// publish  files library.json into the project library: numbered folders under one
//          parent, html prototypes that run, documents, uploaded images. Rerunning it
//          updates what changed and skips the rest, so it is safe to repeat.
const LIB_MARK = 'Made by prototype-to-design-system from ';
const HTML_MAX = 5 * 1024 * 1024;
const shortHash = (buf) => crypto.createHash('sha256').update(buf).digest('hex').slice(0, 8);
const nn = (i) => String(i + 1).padStart(2, '0');
const firstHeading = (md, fallback) => (md.match(/^#\s+(.+)$/m)?.[1] || fallback).replace(/[`*_]/g, '').trim().slice(0, 60);
const htmlTitle = (html, fallback) => (html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] || fallback).replace(/\s+/g, ' ').trim();

function library(protoDir, work, sysDir, flags = {}) {
  const top = flags.folder || 'Design system';
  const lib = path.join(work, 'library'), files = path.join(lib, 'files');
  fs.rmSync(files, { recursive: true, force: true }); fs.mkdirSync(files, { recursive: true });
  const items = [], skipped = [];
  const add = (folder, kind, name, src, data, extra = {}) => {
    const buf = Buffer.isBuffer(data) ? data : Buffer.from(data);
    const ext = kind === 'html' ? '.html' : kind === 'document' ? '.md' : kind === 'iframe' ? '.url' : path.extname(src);
    const file = path.join(files, `${items.length + 1}-${slugFile(name)}${ext}`);
    fs.writeFileSync(file, buf);
    items.push({ folder: [top, ...folder], kind, name, src, hash: shortHash(buf), file: path.resolve(file), bytes: buf.length, ...extra });
  };

  // Storybook only runs live: with --storybook-url (its hosted, lasting URL), file it as an embedded page.
  if (flags['storybook-url']) {
    if (!/^https:\/\//.test(flags['storybook-url'])) { console.error('--storybook-url must be the https URL from `obvious hosted register`, not a sandbox preview link'); process.exit(1); }
    add([], 'iframe', 'Storybook', flags['storybook-url'], flags['storybook-url']);
  }
  // Storybook is the one live place to browse the system: no separate pattern catalog is filed.
  if (flags['catalog-url']) console.error('--catalog-url is no longer used: the library files Storybook only. Ignoring it.');
  // 1 Guide: the documents, README first, then the rest in the order a reader needs them.
  const docs = ['README.md', 'DESIGN-SYSTEM.md', 'PATTERNS.md', 'STORYBOOK.md'].filter((f) => fs.existsSync(path.join(sysDir, f)));
  const guide = docs.map((f) => ({ src: path.join(sysDir, f), md: fs.readFileSync(path.join(sysDir, f), 'utf8') }));
  if (fs.existsSync(path.join(sysDir, 'tokens.css'))) guide.push({ src: path.join(sysDir, 'tokens.css'), md: `# Tokens\n\nEvery value in \`tokens.css\`. Use the tokens, never the raw values.\n\n\`\`\`css\n${fs.readFileSync(path.join(sysDir, 'tokens.css'), 'utf8')}\n\`\`\`\n` });
  guide.forEach((g, i) => add(['1 Guide'], 'document', `Guide ${nn(i)} - ${firstHeading(g.md, path.basename(g.src))}`, g.src, g.md));

  // 2 Prototypes: each prototype as an html artifact, so its states switch and run.
  // Names keep only what differs between the titles: "Acme orders, v2" and "Acme team, v2" become "Orders" and "Team".
  const protos = htmlFiles(protoDir);
  const titles = protos.map((f) => htmlTitle(fs.readFileSync(path.join(protoDir, f), 'utf8'), f.replace(/\.html?$/i, '')).split(' '));
  const common = (rev) => { if (titles.length < 2) return 0; let n = 0; const w = titles.map((t) => (rev ? [...t].reverse() : t)); while (w.every((t) => t.length > n + 1 && t[n] === w[0][n])) n++; return n; };
  const pre = common(false), suf = common(true);
  const short = titles.map((t, i) => { const x = t.slice(pre, t.length - suf).join(' ').replace(/^[,;:·|–-]\s*|[,;:·|–-]\s*$/g, '').trim() || protos[i]; return (x[0].toUpperCase() + x.slice(1)).slice(0, 60); });
  protos.forEach((f, i) => {
    const html = fs.readFileSync(path.join(protoDir, f));
    const name = `Prototype ${nn(i)} - ${short[i]}`;
    if (html.length > HTML_MAX) { add(['2 Prototypes'], 'file', `${name}.html`, path.join(protoDir, f), html); skipped.push(`${f} is ${Math.round(html.length / 1048576)} MB, over the 5 MB html limit: filed as a download, not a live page`); }
    else add(['2 Prototypes'], 'html', name, path.join(protoDir, f), html, { viewport: { width: DESKTOP.width, height: DESKTOP.height } });
  });

  // 3 Patterns: one page per group, each sample as its reference picture with its words.
  const xp = path.join(work, 'extracted.json');
  if (fs.existsSync(xp)) {
    const cfg = JSON.parse(fs.readFileSync(xp, 'utf8'));
    const groups = [...new Set(cfg.patterns.map(navGroupOf))];
    groups.forEach((g, gi) => {
      const pats = cfg.patterns.filter((p) => navGroupOf(p) === g && p.out?.length);
      if (!pats.length) return;
      const comp = composition(cfg);
      const body = pats.map((p) => `<section id="${esc(p.id)}"><h2>${esc(p.name)} <small>${esc(p.kind || 'pattern')}</small></h2>${p.use ? `<p class="use">${esc(p.use)}</p>` : ''}${p.rules ? `<p class="rules">${esc(p.rules)}</p>` : ''}`
        + (comp.get(p.id).built.length ? `<p class="rules">Built from: ${esc(comp.get(p.id).built.join(', '))}.</p>` : '')
        + (comp.get(p.id).props.length ? `<p class="rules">Props: ${esc(comp.get(p.id).props.join('; ').replace(/`/g, ''))}.</p>` : '')
        + p.out.map((o) => {
          const png = path.join(work, o.shot || '');
          const img = o.shot && fs.existsSync(png) ? `<img alt="${esc(o.caption)}" width="${Math.min(o.w, 1100)}" src="data:image/png;base64,${fs.readFileSync(png).toString('base64')}">` : '<p class="missing">No picture: run extract again.</p>';
          return `<figure><figcaption><b>${esc(o.caption)}</b> <code>${esc(o.story)}</code>${o.props ? ` <code>${esc(Object.entries(o.props).map(([k, v]) => `${k}: ${v}`).join(', '))}</code>` : ''} <span>${esc(o.file)}#${esc(o.state)} · ${o.w}×${o.h}${o.vw < 768 ? ' · phone' : ''}</span></figcaption><div class="pic">${img}</div><details><summary>Exact words</summary><pre>${esc((o.text || '').trim())}</pre></details></figure>`;
        }).join('') + '</section>').join('');
      const nav = pats.map((p) => `<a href="#${esc(p.id)}">${esc(p.name)}</a>`).join('');
      const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(cfg.title || 'Patterns')}: ${esc(g)}</title><style>
body{margin:0;font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;color:#1d2129;background:#fafaf7}
header{position:sticky;top:0;background:#fff;border-bottom:1px solid #e3e5df;padding:14px 32px;z-index:1}h1{font-size:20px;margin:0 0 6px}
nav a{margin-right:14px;color:#3b5bdb;text-decoration:none;font-size:14px}main{padding:8px 32px 48px;max-width:1180px}
section{margin-top:32px}h2{font-size:18px;margin:0 0 4px}h2 small{font-weight:400;color:#6b7180;font-size:13px}.use,.rules{margin:4px 0;max-width:780px}.rules{color:#454a55}
figure{margin:16px 0 0;background:#fff;border:1px solid #e3e5df;border-radius:10px;padding:12px 16px}figcaption{font-size:14px;margin-bottom:10px}figcaption code{background:#f1f2ee;padding:1px 6px;border-radius:4px;font-size:12px}figcaption span{color:#6b7180;font-size:12px;margin-left:8px}
.pic{overflow:auto;background:repeating-conic-gradient(#f4f5f1 0 25%,#fff 0 50%) 0 0/16px 16px;border-radius:6px;padding:8px}.pic img{display:block;max-width:100%;height:auto}
details{margin-top:8px;font-size:13px}pre{white-space:pre-wrap;background:#f6f7f3;padding:8px 10px;border-radius:6px;margin:6px 0 0}.missing{color:#b42318}
</style></head><body><header><h1>${esc(g)}</h1><nav>${nav}</nav></header><main><p>Each sample is a picture of the prototype at its real size, with its exact words. The live versions are in Storybook under <code>Reference/${esc(g)}</code>.</p>${body}</main></body></html>`;
      if (page.length > HTML_MAX) skipped.push(`Patterns page "${g}" is over 5 MB: split the group in patterns.json`);
      else add(['3 Patterns'], 'html', `Patterns ${nn(gi)} - ${g}`, `${xp}#${g}`, page, { viewport: { width: 1200, height: 900 } });
    });
  } else skipped.push('No extracted.json yet: run extract before library to include the patterns');

  // 4 Brand assets: the named files in <system>/assets (step 3), else the captured ones.
  const assetDir = fs.existsSync(path.join(sysDir, 'assets')) ? path.join(sysDir, 'assets') : path.join(work, 'assets');
  if (fs.existsSync(assetDir)) fs.readdirSync(assetDir).filter((f) => /\.(svg|png|jpe?g|gif|webp|ico)$/i.test(f)).sort()
    .forEach((f, i) => add(['4 Brand assets'], 'file', `Asset ${nn(i)} - ${f}`, path.join(assetDir, f), fs.readFileSync(path.join(assetDir, f))));

  // 5 Screens: every captured state, one subfolder per prototype, in state order.
  const shots = path.join(work, 'screenshots');
  if (!flags['no-screens'] && fs.existsSync(shots) && fs.existsSync(path.join(work, 'states.json'))) {
    const states = JSON.parse(fs.readFileSync(path.join(work, 'states.json'), 'utf8'));
    const byFile = [...new Set(states.map((s) => s.file))];
    byFile.forEach((file, fi) => {
      states.filter((s) => s.file === file).forEach((s, si) => {
        const png = path.join(shots, `${path.basename(s.file, '.html')}--${s.state.replace(/[^\w@-]/g, '_')}.png`);
        if (!fs.existsSync(png)) return;
        // "settings: Settings (390 px)" → "Screen 07 - Settings, phone (settings-phone).png"
        let desc = String(s.label || '').replace(/^[^:]*:\s*/, '').replace(/\s*\(\d+ ?px\)/g, '').replace(/["“”]/g, '').replace(/[\\/:*?<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
        if (desc.length > 50) desc = desc.slice(0, 50).replace(/[\s,;]+\S*$/, '') + '…';
        const phone = s.width && s.width < 768 ? ', phone' : '';
        add(['5 Screens', `Screens ${nn(fi)} - ${path.basename(file, '.html')}`], 'file', `Screen ${nn(si)} - ${desc ? desc + phone + ' (' + s.state + ')' : s.state + phone}.png`, png, fs.readFileSync(png));
      });
    });
  }

  // 6 Checks: the latest compare report.
  const rep = path.join(work, 'compare', 'REPORT.md');
  if (fs.existsSync(rep)) add(['6 Checks'], 'document', `Check 01 - ${firstHeading(fs.readFileSync(rep, 'utf8'), 'Storybook compare')}`, rep, fs.readFileSync(rep, 'utf8'));

  write(path.join(lib, 'library.json'), { top, made: new Date().toISOString().slice(0, 10), version: VERSION, items });
  const count = (k) => items.filter((x) => x.kind === k).length;
  console.log(`Wrote ${path.join(lib, 'library.json')}: ${items.length} items under "${top}" (${count('html')} html pages, ${count('document')} documents, ${count('file')} files).`);
  for (const f of [...new Set(items.map((x) => x.folder.join(' / ')))]) console.log(`  ${f}: ${items.filter((x) => x.folder.join(' / ') === f).length}`);
  for (const s of skipped) console.log(`Note: ${s}`);
  console.log(`Next: node ds.mjs publish ${work}`);
}

async function publish(work, flags = {}) {
  const libPath = path.join(work, 'library', 'library.json');
  if (!fs.existsSync(libPath)) { console.error(`No ${libPath}: run library first.`); process.exit(1); }
  const lib = JSON.parse(fs.readFileSync(libPath, 'utf8'));
  const { createRequire } = await import('node:module');
  let sdk;
  try { ({ sdk } = createRequire(import.meta.url)(process.env.OBVIOUS_SDK_PATH || 'obvious')); }
  catch { console.error('The Obvious SDK is not here (require("obvious") failed). Run publish inside an Obvious sandbox.'); process.exit(1); }
  const dry = !!flags['dry-run'];
  // Obvious stops a command after 5 minutes and its API token lasts about as long, so stop
  // cleanly well before either and let the next run carry on.
  const budget = (Number(flags.budget) || 200) * 1000, t0 = Date.now();
  let outOfTime = false;
  const all = async (fn) => { const out = []; for (let offset = 0; ; offset += 100) { const r = await fn({ limit: 100, offset }); const got = r?.items || []; out.push(...got); if (got.length < 100) return out; } };
  const describe = (it) => `${LIB_MARK}${it.src} (${it.hash}), ${lib.made}. Rebuild it with the skill; don't edit it here.`;
  const rows = [];
  try {
    const folders = await all((p) => sdk.artifactFolders.list(p));
    const folderId = new Map(folders.map((f) => [`${f.parentFolderId || ''}/${f.name}`, f.id]));
    const ensure = async (names) => {
      let parent = '';
      for (const name of names) {
        const key = `${parent}/${name}`;
        if (!folderId.has(key)) {
          const f = dry ? { id: `fld_new${folderId.size}` } : await sdk.artifactFolders.create({ name, ...(parent ? { parentFolderId: parent } : {}) });
          folderId.set(key, f.id);
        }
        parent = folderId.get(key);
      }
      return parent;
    };
    const arts = await all((p) => sdk.artifacts.list(p));
    const bySrc = new Map();
    for (const a of arts) { const m = (a.description || '').startsWith(LIB_MARK) && a.description.slice(LIB_MARK.length).match(/^(.+) \(([0-9a-f]{8})\)/); if (m) bySrc.set(m[1], { ...a, hash: m[2] }); }
    const fileList = await all((p) => sdk.files.list(p));
    for (const it of lib.items) {
      if (Date.now() - t0 > budget) { outOfTime = true; break; }
      const target = await ensure(it.folder);
      const row = { folder: it.folder.slice(1).join(' / '), name: it.name, status: '' };
      if (it.kind === 'file') {
        const same = fileList.find((f) => f.folderId === target && (f.name === it.name || f.originalName === it.name));
        // An upload whose move was cut off sits at the project root: file it instead of uploading it again.
        const stray = !same && fileList.find((f) => !f.folderId && (f.name === it.name || f.originalName === it.name) && f.size === it.bytes);
        if (same) row.status = same.size === it.bytes ? 'unchanged' : 'changed: delete the old file in Obvious, then publish again';
        else if (stray) { if (!dry) await sdk.artifactFolders.moveItem({ itemType: 'file', itemId: stray.id, targetFolderId: target }); stray.folderId = target; row.status = 'moved into its folder'; }
        else if (dry) row.status = 'would upload';
        else { const f = await sdk.files.upload({ path: it.file, name: it.name }); await sdk.artifactFolders.moveItem({ itemType: 'file', itemId: f.id, targetFolderId: target }); row.status = 'uploaded'; }
      } else {
        const body = fs.readFileSync(it.file, 'utf8');
        const have = bySrc.get(it.src);
        const payload = it.kind === 'html' ? { html: { content: body, ...(it.viewport ? { viewport: it.viewport } : {}) } } : it.kind === 'iframe' ? { iframe: { url: body } } : { content: body };
        if (have && have.hash === it.hash && have.name === it.name) row.status = 'unchanged';
        else if (dry) row.status = have ? 'would update' : 'would create';
        else if (have) {
          const extra = it.kind === 'html' ? { expectedUpdatedAt: (await sdk.artifacts.get({ artifactId: have.id })).updatedAt } : {};
          await sdk.artifacts.update({ artifactId: have.id, name: it.name, description: describe(it), ...payload, ...extra });
          row.status = 'updated';
        } else {
          const a = await sdk.artifacts.create({ type: it.kind, name: it.name, description: describe(it), ...payload });
          bySrc.set(it.src, { ...a, hash: it.hash, folderId: null });
          row.status = 'created';
        }
        const now = bySrc.get(it.src); if (now) row.id = now.id;
        if (!dry && now && now.folderId !== target) { await sdk.artifactFolders.moveItem({ itemType: 'artifact', itemId: now.id, targetFolderId: target }); now.folderId = target; if (row.status === 'unchanged') row.status = 'moved into its folder'; }
      }
      rows.push(row);
      console.log(`${row.status.padEnd(12)} ${row.folder ? row.folder + ' / ' : ''}${row.name}`);
    }
  } catch (e) {
    const code = e?.code || '';
    console.error(code === 'UNAUTHORIZED'
      ? `Stopped after ${rows.length} of ${lib.items.length}: the API token expired. Run publish again as a new command; it skips what is already filed.`
      : `Stopped after ${rows.length} of ${lib.items.length}: ${code} ${e?.message || e}. Fix it and run publish again; it skips what is already filed.`);
    process.exitCode = code === 'UNAUTHORIZED' ? 75 : 1;
  }
  if (outOfTime) { console.error(`Stopped after ${rows.length} of ${lib.items.length} to stay inside the command time limit. Run publish again as a new command (exit code 75 means "run again"); it skips what is already filed.`); process.exitCode = 75; }
  // Anything at the project root is outside every folder: list it so the run ends clean.
  let loose = [];
  if (!process.exitCode) try {
    const known = new Set(rows.map((r) => r.id).filter(Boolean));
    const la = (await all((p) => sdk.artifacts.list(p))).filter((a) => !a.folderId && !known.has(a.id)).map((a) => `artifact "${a.name}" (${a.id})`);
    const lf = (await all((p) => sdk.files.list(p))).filter((f) => !f.folderId).map((f) => `file "${f.name || f.originalName}" (${f.id})`);
    loose = [...la, ...lf];
  } catch { /* listing is a courtesy; the filing is done */ }
  // Lasting links for what people open first: sandbox preview URLs expire, these don't.
  if (!dry) for (const row of rows) if (row.id && /^(|1 Guide|2 Prototypes|3 Patterns)$/.test(row.folder)) {
    try { row.url = (await sdk.files.getUrl({ resourceType: 'artifact', resourceId: row.id }))?.url || ''; } catch { row.url = ''; }
  }
  const linked = rows.filter((r) => r.url);
  const report = ['# Library', '', `${rows.length} of ${lib.items.length} items checked under "${lib.top}"${dry ? ' (dry run, nothing written)' : ''}.`, '', '| Folder | Name | Status |', '| --- | --- | --- |',
    ...rows.map((r) => `| ${r.folder} | ${r.url ? `[${r.name.replace(/\|/g, '/')}](${r.url})` : r.name.replace(/\|/g, '/')} | ${r.status} |`)];
  if (linked.length) report.splice(3, 0, '', '## Where to look', '', ...linked.map((r) => `- [${r.name}](${r.url})`), '');
  if (loose.length) report.push('', '## Loose at the project root', '', 'Not part of the library. Say what each is; propose deleting the ones this build made, one at a time.', '', ...loose.map((l) => `- ${l}`));
  write(path.join(work, 'library', 'PUBLISHED.md'), report.join('\n') + '\n');
  const tally = rows.reduce((m, r) => ((m[r.status.split(':')[0]] = (m[r.status.split(':')[0]] || 0) + 1), m), {});
  if (linked.length) console.log(`\nWhere to look:\n${linked.map((r) => `  ${r.name}: ${r.url}`).join('\n')}`);
  if (loose.length) console.log(`\nLoose at the project root (${loose.length}), outside every folder:\n${loose.map((l) => '  ' + l).join('\n')}\nSay what each is and propose deleting the ones this build made, one card per item.`);
  else if (!process.exitCode && !dry) console.log('\nNothing loose at the project root.');
  console.log(`\n${Object.entries(tally).map(([k, v]) => `${v} ${k}`).join(', ')}. Report: ${path.join(work, 'library', 'PUBLISHED.md')}`);
}

const [cmd, ...args] = process.argv.slice(2);
const VALUED = ['--states', '--root', '--storybook', '--renderer', '--prefix', '--threshold', '--folder', '--storybook-url', '--catalog-url', '--budget'];
const flags = { phone: args.includes('--phone'), check: args.includes('--check'), 'no-screens': args.includes('--no-screens'), 'dry-run': args.includes('--dry-run') };
for (const f of VALUED) { const i = args.indexOf(f); if (i >= 0) flags[f.slice(2)] = args[i + 1]; }
if (flags.threshold) flags.threshold = Number(flags.threshold);
const pos = args.filter((a, i) => !a.startsWith('--') && !VALUED.includes(args[i - 1]));
const USAGE = `ds.mjs ${VERSION}
Usage:
  node ds.mjs capture <prototypes-dir> <work-dir> [--root selector] [--phone] [--states states.json]
  node ds.mjs candidates <work-dir>
  node ds.mjs extract <prototypes-dir> <work-dir> <patterns.json> [--check]
  node ds.mjs build   <work-dir> <out-dir> <patterns.json> [--storybook <stories-dir>] [--renderer react|html] [--prefix Patterns]
  node ds.mjs compare <storybook-url> <work-dir> [--prefix Patterns] [--threshold 0.02]
  node ds.mjs library <prototypes-dir> <work-dir> <system-dir> [--folder "Design system"] [--no-screens] [--storybook-url <hosted url>]
  node ds.mjs publish <work-dir> [--dry-run] [--budget 200]
  node ds.mjs version`;
if (cmd === 'version' || cmd === '--version') console.log(`ds.mjs ${VERSION} (commands: capture candidates extract build compare library publish)`);
else if (cmd === 'capture' && pos.length >= 2) await capture(pos[0], pos[1], flags);
else if (cmd === 'extract' && pos.length >= 3) await extract(pos[0], pos[1], pos[2], flags);
else if (cmd === 'build' && pos.length >= 3) build(pos[0], pos[1], pos[2], flags);
else if (cmd === 'compare' && pos.length >= 2) await compare(pos[0], pos[1], flags);
else if (cmd === 'candidates' && pos.length >= 1) candidates(pos[0], flags);
else if (cmd === 'library' && pos.length >= 3) library(pos[0], pos[1], pos[2], flags);
else if (cmd === 'publish' && pos.length >= 1) await publish(pos[0], flags);
else { console.error(USAGE); process.exit(2); }
