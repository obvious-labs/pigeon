import { readFileSync } from 'node:fs';

import { expect, it, describe } from 'vitest';

import {
  DEPLOY_ENV_DESCRIPTION,
  DEPLOY_STORES,
  DEPLOY_ENV_KEYS,
  deployButtonUrl,
  PUBLIC_REPO_URL,
} from './deploy-button';
import { parseInlineSpans } from '../../../scripts/docs-parser';

/**
 * The env-contract guarantee (OD-11 btn-url): every key the deploy button
 * pre-creates must exist in src/env.ts, so the button cannot drift from the
 * contract the app actually validates. src/env.ts is read as source, not
 * imported, because the test pins the contract's text — the one file lint
 * allows to read process.env.
 */
const envSource = readFileSync(new URL('../../env.ts', import.meta.url), 'utf8');

describe('deployButtonUrl (OD-11)', () => {
  it('builds the Vercel clone URL for the public repository', () => {
    const url = new URL(deployButtonUrl());
    expect(url.origin + url.pathname).toBe('https://vercel.com/new/clone');
    expect(url.searchParams.get('repository-url')).toBe(PUBLIC_REPO_URL);
    expect(url.searchParams.get('project-name')).toBe('pigeon');
  });

  it('pre-creates only env keys the contract in src/env.ts knows', () => {
    const url = new URL(deployButtonUrl());
    const keys = (url.searchParams.get('env') ?? '').split(',');
    expect(keys.length).toBeGreaterThan(0);
    for (const key of keys) {
      // As `raw.KEY` (the contract reads process.env) or a quoted literal
      // (the boot-required list). A bare substring would false-positive on
      // shared prefixes.
      expect(envSource).toMatch(new RegExp(`(raw\\.${key}\\b|'${key}')`));
    }
  });

  it('exposes the same keys as DEPLOY_ENV_KEYS, so the list is one thing', () => {
    const url = new URL(deployButtonUrl());
    expect((url.searchParams.get('env') ?? '').split(',')).toEqual([...DEPLOY_ENV_KEYS]);
  });

  it('asks only for the three boot-required keys, never the optionals', () => {
    // Vercel treats every env= key as a required field in the deploy flow
    // (blank is not optional), so listing the optional keys would force
    // self-hosters through fields they do not need; they add those in
    // Project Settings per service instead.
    expect(DEPLOY_ENV_KEYS).toEqual([
      'BETTER_AUTH_SECRET',
      'RESEND_API_KEY',
      'CREDENTIAL_ENCRYPTION_KEYS',
    ]);
    expect(DEPLOY_ENV_KEYS.length).toBe(3);
  });

  it('says how to get each value and links the env reference docs absolutely', () => {
    const url = new URL(deployButtonUrl());
    expect(url.searchParams.get('envDescription')).toBe(DEPLOY_ENV_DESCRIPTION);
    for (const key of DEPLOY_ENV_KEYS) expect(DEPLOY_ENV_DESCRIPTION).toContain(key);
    expect(DEPLOY_ENV_DESCRIPTION).toContain('openssl rand -base64 32');
    expect(DEPLOY_ENV_DESCRIPTION).toContain('resend.com/api-keys');
    expect(DEPLOY_ENV_DESCRIPTION).toContain('Project Settings');
    // Followed from vercel.com, so a relative link would land on Vercel.
    expect(url.searchParams.get('envLink')).toBe(
      'https://trypigeon.app/docs/self-hosting#environment-variables',
    );
  });

  it('creates the Neon database in the flow, so the first build can migrate', () => {
    const url = new URL(deployButtonUrl());
    expect(JSON.parse(url.searchParams.get('stores') ?? 'null')).toEqual(DEPLOY_STORES);
    expect(DEPLOY_STORES).toEqual([
      { type: 'integration', integrationSlug: 'neon', productSlug: 'neon', protocol: 'storage' },
    ]);
    expect(url.searchParams.get('repository-name')).toBe('pigeon');
  });

  it('introduces Pigeon on the deploy page', () => {
    const url = new URL(deployButtonUrl());
    expect(url.searchParams.get('demo-title')).toBe('Pigeon');
    expect(url.searchParams.get('demo-url')).toBe('https://trypigeon.app');
    expect(url.searchParams.get('demo-image')).toBe(
      'https://raw.githubusercontent.com/obvious-labs/pigeon/main/public/og.png',
    );
  });

  it('never pre-creates the hosted-only, flag, or dev-only levers', () => {
    // SITE_WIDGET_KEY is the hosted-mode lever (DB-5): a fork must not set
    // it. NEXT_PUBLIC_REPO_IS_PUBLIC is the DB-7 gate the button itself
    // renders behind. DATABASE_URL comes from Neon's storage integration
    // (D-01). ALLOW_TEST_SIGNIN / ALLOW_FAULT_SWITCHES are dev-only checker
    // mechanisms; ENV_ID is derived.
    for (const absent of [
      'SITE_WIDGET_KEY',
      'NEXT_PUBLIC_REPO_IS_PUBLIC',
      'DATABASE_URL',
      'ALLOW_TEST_SIGNIN',
      'ALLOW_FAULT_SWITCHES',
      'ENV_ID',
    ]) {
      expect(DEPLOY_ENV_KEYS).not.toContain(absent);
    }
  });

  it('always percent-encodes parentheses, so the URL cannot break a markdown badge', () => {
    // A raw ')' inside a markdown inline destination closes it early (the
    // checker's D1 finding on the self-hosting badge). URLSearchParams
    // encodes ( and ) in query values; pin it so a description rewrite can
    // never reintroduce a raw paren.
    expect(DEPLOY_ENV_DESCRIPTION).toContain('(');
    expect(DEPLOY_ENV_DESCRIPTION).toContain(')');
    const url = deployButtonUrl();
    expect(url).toContain('%28');
    expect(url).toContain('%29');
    expect(url).not.toMatch(/[()]/); // no raw parens anywhere in the URL
  });

  it('renders as one linked image in every markdown badge that embeds it', () => {
    // The badge line in each markdown surface, built exactly as the file
    // carries it: [![alt](button)](url). With any envDescription content,
    // including parentheses, the parser must see a single linked image with
    // the deploy URL as href (the D1 regression: a raw paren split the
    // badge into a label fragment and raw text on the page).
    const badge = `[![Deploy with Vercel](https://vercel.com/button)](${deployButtonUrl()})`;
    const spans = parseInlineSpans(badge, 'docs');
    expect(spans).toHaveLength(1);
    expect(spans[0]).toEqual({
      kind: 'image',
      src: 'https://vercel.com/button',
      alt: 'Deploy with Vercel',
      href: deployButtonUrl(),
    });
  });

  it('matches the badge URL in the README and the self-hosting doc byte for byte', () => {
    // The two markdown surfaces carry the badge; the home page builds the
    // link in TSX. All three must be the same URL, from this one function,
    // so the deploy flow cannot drift from the docs (the D2 finding: the
    // README still listed the old 25-key pre-create set).
    const repoRoot = new URL('../../..', import.meta.url);
    for (const file of ['README.md', 'docs/self-hosting.md']) {
      const markdown = readFileSync(new URL(file, repoRoot), 'utf8');
      const match = markdown.match(
        /\[!\[Deploy with Vercel\]\(https:\/\/vercel\.com\/button\)\]\(([^)]+)\)/,
      );
      expect(match, `${file} carries a Deploy with Vercel badge`).not.toBeNull();
      expect(match![1], `${file} badge URL matches deployButtonUrl()`).toBe(deployButtonUrl());
    }
  });
});
