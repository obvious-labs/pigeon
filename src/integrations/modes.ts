import type { Env } from '@/env';

/**
 * The three adapter modes from decision 0008. Every third party sits behind
 * an adapter that picks its implementation from the mode, never from a
 * per-call check.
 */
export type AdapterMode = 'emulated' | 'development' | 'production';

/**
 * The environment matrix (AGENTS.md): CI and sandboxes emulate, preview uses
 * development keys, production uses production keys. Emulated is the default
 * so CI stays offline and no real credential is ever required.
 */
export function resolveAdapterMode(env: Pick<Env, 'appEnv'>): AdapterMode {
  switch (env.appEnv) {
    case 'ci':
    case 'sandbox':
      return 'emulated';
    case 'preview':
      return 'development';
    case 'production':
      return 'production';
    default: {
      throw new Error(`Unknown app environment: ${String(env.appEnv)}`);
    }
  }
}

/**
 * Decision 0008's guard, the reverse direction: the emulated adapter is the
 * CI/sandbox double, so a deployed environment (preview or production) must
 * never serve a mailbox read through it — even if a caller passes `mode`
 * explicitly, bypassing `resolveAdapterMode`. Guard violations fail loudly
 * (the src/env.ts contract), never silently as scripted data in a real
 * render (the demo-mailbox verdict, todo_O780tOC1, 2026-12-09).
 */
export function isDeployedEnv(appEnv: Env['appEnv']): boolean {
  return appEnv === 'preview' || appEnv === 'production';
}

export function assertNotEmulatedOnDeployed(env: Pick<Env, 'appEnv'>, mode: AdapterMode): void {
  if (mode === 'emulated' && isDeployedEnv(env.appEnv)) {
    throw new Error(
      `The emulated adapter cannot serve a mailbox read while APP_ENV is ${env.appEnv} ` +
        '(decision 0008): emulated belongs to CI and sandboxes only.',
    );
  }
}
