import { AdapterFaultError } from '@/integrations/faults';
import type {
  ChannelMessage,
  SharedChannel,
  SlackConnectResult,
  SlackConnector,
  SlackPostReplyResult,
} from '@/integrations/slack/types';
import { createFaultGate, type FaultSwitches } from './fault-gate';

/**
 * The Slack double: scripted shared customer channels and thread messages,
 * an in-thread outbox, and a declined state that refuses to read anything
 * with the W-53 copy.
 */

export interface SentSlackReply {
  threadId: string;
  text: string;
  postedAt: string;
}

export interface SlackDoubleConfig {
  sharedChannels?: SharedChannel[];
  messages?: ChannelMessage[];
  connected?: boolean;
}

export interface SlackDouble extends SlackConnector {
  readonly switches: FaultSwitches;
  /** Everything postReply accepted, oldest first. */
  readonly outbox: readonly SentSlackReply[];
  setConnected(connected: boolean): void;
}

const DECLINED_COPY = 'Slack was not connected. Nothing was read.';

function defaultChannels(): SharedChannel[] {
  return [
    { channelId: 'C-support', name: '#support' },
    { channelId: 'C-feedback', name: '#customer-feedback' },
  ];
}

export function createSlackDouble(config: SlackDoubleConfig = {}): SlackDouble {
  const sharedChannels: SharedChannel[] = config.sharedChannels ?? defaultChannels();
  const messages: ChannelMessage[] = config.messages ?? [];
  const outbox: SentSlackReply[] = [];
  const { gate, switches } = createFaultGate('Slack');
  let connected = config.connected ?? true;

  const declinedFault = (): AdapterFaultError =>
    new AdapterFaultError({ kind: 'declined', message: DECLINED_COPY });

  return {
    switches,
    outbox,
    setConnected(next) {
      connected = next;
    },

    async connect(): Promise<SlackConnectResult> {
      await gate();
      if (!connected) return { ok: false, reason: DECLINED_COPY };
      return { ok: true, sharedChannels: sharedChannels.length };
    },

    async fetchSharedChannelMessages(channelId) {
      await gate();
      if (!connected) throw declinedFault();
      return messages
        .filter((message) => message.channelId === channelId)
        .map((message) => ({ ...message }));
    },

    async postReply(threadId: string, text: string): Promise<SlackPostReplyResult> {
      await gate();
      if (!connected) throw declinedFault();
      const postedAt = new Date().toISOString();
      outbox.push({ threadId, text, postedAt });
      return { ok: true, postedAt };
    },
  };
}
