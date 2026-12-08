import { AdapterNotImplementedError } from '../errors';
import { type AdapterMode } from '../modes';
import { createGithubDouble } from '@/test-support/github-double';
import type { GithubConnector } from './types';

/**
 * Mode dispatch (decision 0008): emulated is the default everywhere but a
 * production deploy. The emulated connector is the scripted double from
 * src/test-support — comment on issues and read pull requests, nothing else
 * (W-56). The real GitHub adapter arrives with its connection package.
 */
export function createGithubConnector(
  mode: AdapterMode,
  emulated?: GithubConnector,
): GithubConnector {
  if (mode === 'emulated') return emulated ?? createGithubDouble();
  throw new AdapterNotImplementedError('GitHub', mode);
}
