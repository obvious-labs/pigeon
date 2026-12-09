import type { ChatAuthorization, ChatWidgetConnector } from '@/integrations/chatwidget/types';
import { createFaultGate, type FaultSwitches } from './fault-gate';

/**
 * The chat widget double: a site allow-list and a key check (C-10). A
 * request with no key is not set up; a site not on the list is not
 * allowed — each refusal gets the widget screen's own words.
 */

export interface ChatWidgetDoubleConfig {
  allowedSites?: string[];
}

export interface ChatWidgetDouble extends ChatWidgetConnector {
  readonly switches: FaultSwitches;
  allowSite(siteId: string): void;
  disallowSite(siteId: string): void;
  readonly allowedSites: readonly string[];
}

const NOT_SET_UP_COPY = 'This chat is not set up';
const NOT_ALLOWED_COPY = 'Chat is not available on this site';

function defaultAllowedSites(): string[] {
  return ['app.birdseed.example', 'docs.birdseed.example'];
}

export function createChatWidgetDouble(config: ChatWidgetDoubleConfig = {}): ChatWidgetDouble {
  const allowedSites: string[] = config.allowedSites ?? defaultAllowedSites();
  const { gate, switches } = createFaultGate('The chat widget');

  return {
    switches,
    allowedSites,
    allowSite(siteId) {
      if (!allowedSites.includes(siteId)) allowedSites.push(siteId);
    },
    disallowSite(siteId) {
      const index = allowedSites.indexOf(siteId);
      if (index !== -1) allowedSites.splice(index, 1);
    },

    async checkSite(siteId: string, widgetKey: string | undefined): Promise<ChatAuthorization> {
      await gate();
      if (widgetKey === undefined || widgetKey === '') {
        return { allowed: false, reason: NOT_SET_UP_COPY };
      }
      if (!allowedSites.includes(siteId)) {
        return { allowed: false, reason: NOT_ALLOWED_COPY };
      }
      return { allowed: true, siteId };
    },
  };
}
