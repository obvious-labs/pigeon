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
