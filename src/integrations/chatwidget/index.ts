import { AdapterNotImplementedError } from '../errors';
import { type AdapterMode } from '../modes';
import { createChatWidgetDouble } from '@/test-support/chatwidget-double';
import type { ChatWidgetConnector } from './types';

/**
 * Mode dispatch (decision 0008): emulated is the default everywhere but a
 * production deploy. The emulated connector is the scripted double from
 * src/test-support — site allow-list plus key (C-10). The real chat widget
 * backend arrives with its connection package.
 */
export function createChatWidgetConnector(
  mode: AdapterMode,
  emulated?: ChatWidgetConnector,
): ChatWidgetConnector {
  if (mode === 'emulated') return emulated ?? createChatWidgetDouble();
  throw new AdapterNotImplementedError('chat widget', mode);
}
