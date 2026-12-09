import { CredentialModeError } from '../errors';
import { type AdapterMode } from '../modes';
import { createGithubDouble } from '@/test-support/github-double';
import { createGithubApiConnector } from './api';
import type { GithubConnector } from './types';

export interface GithubConnectorOptions {
  /** The workspace's GitHub App installation id, stored at connect time. */
  installationId?: string;
  /** The App credentials validated env holds in a deployed environment. */
  appId?: string;
  privateKey?: string;
}

/**
 * Mode dispatch (decision 0008): emulated is the default everywhere but a
 * deployed environment. The emulated connector is the scripted double from
 * src/test-support — comment on issues and read pull requests in linked
 * repos, nothing else (W-56). The real connector is the GitHub REST adapter,
 * driven by the workspace's stored installation id: every call mints a fresh
 * short-lived installation token from the app's JWT, so a token never
 * outlives a request.
 */
export function createGithubConnector(
  mode: AdapterMode,
  emulated?: GithubConnector,
  options?: GithubConnectorOptions,
): GithubConnector {
  if (mode === 'emulated') return emulated ?? createGithubDouble();
  if (!options?.installationId) {
    throw new CredentialModeError(
      'The real GitHub adapter needs the workspace connection the callback stored. ' +
        'Connect GitHub again to record one.',
    );
  }
  if (!options.appId || !options.privateKey) {
    throw new CredentialModeError(
      'The real GitHub adapter needs the GitHub App credentials (GITHUB_APP_ID, ' +
        'GITHUB_PRIVATE_KEY) set in this environment.',
    );
  }
  return createGithubApiConnector({
    installationId: options.installationId,
    appId: options.appId,
    privateKey: options.privateKey,
  });
}
