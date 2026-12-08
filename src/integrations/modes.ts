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
