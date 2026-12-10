import { readFileSync } from 'node:fs';

import { expect, it, describe } from 'vitest';

import {
  DEPLOY_ENV_DESCRIPTION,
  DEPLOY_ENV_KEYS,
  deployButtonUrl,
  PUBLIC_REPO_URL,
} from './deploy-button';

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

  it('describes the fields and links the env reference docs', () => {
    const url = new URL(deployButtonUrl());
    expect(url.searchParams.get('envDescription')).toBe(DEPLOY_ENV_DESCRIPTION);
    expect(DEPLOY_ENV_DESCRIPTION).toContain('Only the three values are required to boot');
    expect(DEPLOY_ENV_DESCRIPTION).toContain('Project Settings');
    expect(url.searchParams.get('envLink')).toBe('/docs/self-hosting#environment-variables');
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
});
