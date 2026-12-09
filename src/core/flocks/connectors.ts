/**
 * The live connectors the flocks edges use, built here (core) because the
 * boundary rule lets core call integrations and keeps the app actions
 * free of provider imports. Tests pass their own doubles instead.
 */
import { getEnv } from '@/env';
import { createGithubConnector } from '@/integrations/github';
import { createEmailConnector } from '@/integrations/email';
import { createSlackConnector } from '@/integrations/slack';
import { resolveAdapterMode } from '@/integrations/modes';
import type { GithubConnector } from '@/integrations/github/types';
import type { EmailConnector } from '@/integrations/email/types';
import type { SlackConnector } from '@/integrations/slack/types';
import { AdapterNotImplementedError } from '@/integrations/errors';

export interface FlockLiveConnectors {
  github: GithubConnector;
  delivery: { slack?: SlackConnector; email?: EmailConnector };
}

/** The connectors a signed-in edge uses against the live providers. */
export function flockLiveConnectors(): FlockLiveConnectors {
  const mode = resolveAdapterMode(getEnv());
  return {
    github: createGithubConnector(mode),
    delivery: {
      slack: createSlackConnector(mode),
      email: createEmailConnector(mode),
    },
  };
}

/** The connectors the landing sweep uses: GitHub may be absent. */
export interface FlockLandingsConnectors {
  /** Null only where decision 0008 has no real adapter yet; the sweep
   * never calls GitHub (the merge-simulation route records the shipped
   * status), so its absence is not a landing failure. */
  github: GithubConnector | null;
  delivery: { slack?: SlackConnector; email?: EmailConnector };
}

/**
 * The connectors the flock-landings cron uses (decision 0008). Unlike
 * `flockLiveConnectors`, an unimplemented connector does not throw: the
 * cron runs every five minutes, and a connector no adapter exists for is
 * a skip, not an error — delivery goes out only through live channels.
 */
export function flockLandingsConnectors(): FlockLandingsConnectors {
  const mode = resolveAdapterMode(getEnv());
  let github: GithubConnector | null = null;
  try {
    github = createGithubConnector(mode);
  } catch (error) {
    if (!(error instanceof AdapterNotImplementedError)) throw error;
  }
  let slack: SlackConnector | undefined;
  try {
    slack = createSlackConnector(mode);
  } catch (error) {
    if (!(error instanceof AdapterNotImplementedError)) throw error;
  }
  return { github, delivery: { slack, email: createEmailConnector(mode) } };
}
