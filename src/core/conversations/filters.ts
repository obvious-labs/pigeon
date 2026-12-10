/**
 * The queue filter pills of W-14, in the order the prototype draws them:
 * All / Needs you / Ami handled / Snoozed / Done. The URL carries the key;
 * anything else reads as All.
 *
 * CK-13: the address style for query params is hyphens, matching the
 * pigeonhole decision (PR #184). The domain key keeps the historical
 * underscore spelling — it names the queue in the data layer — while the
 * URL spells it with hyphens; parseFilter still accepts the old spelling
 * so links and bookmarks written before the change keep working.
 */
import type { QueueFilter } from '@/data-access/types';

export interface FilterChoice {
  key: QueueFilter;
  label: string;
  /** The value the URL carries: hyphenated for the multi-word filters. */
  urlKey: string;
}

export const FILTERS: FilterChoice[] = [
  { key: 'all', label: 'All', urlKey: 'all' },
  { key: 'needs_you', label: 'Needs you', urlKey: 'needs-you' },
  { key: 'ami_handled', label: 'Ami handled', urlKey: 'ami-handled' },
  { key: 'snoozed', label: 'Snoozed', urlKey: 'snoozed' },
  { key: 'done', label: 'Done', urlKey: 'done' },
];

export function parseFilter(value: string | undefined): QueueFilter {
  const choice = FILTERS.find((filter) => filter.key === value || filter.urlKey === value);
  return choice ? choice.key : 'all';
}
