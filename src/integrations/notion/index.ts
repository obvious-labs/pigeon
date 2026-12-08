import { AdapterNotImplementedError } from '../errors';
import { type AdapterMode } from '../modes';
import { createNotionDouble } from '@/test-support/notion-double';
import type { NotionConnector } from './types';

/**
 * Mode dispatch (decision 0008): emulated is the default everywhere but a
 * production deploy. The emulated connector is the scripted double from
 * src/test-support — read-only (W-55). The real Notion adapter arrives with
 * its connection package.
 */
export function createNotionConnector(
  mode: AdapterMode,
  emulated?: NotionConnector,
): NotionConnector {
  if (mode === 'emulated') return emulated ?? createNotionDouble();
  throw new AdapterNotImplementedError('Notion', mode);
}
