/**
 * The queue filter pills of W-14, in the order the prototype draws them:
 * All / Needs you / Ami handled / Snoozed / Done. The URL carries the key;
 * anything else reads as All.
 */
import type { QueueFilter } from '@/data-access/types';

export interface FilterChoice {
  key: QueueFilter;
  label: string;
}

export const FILTERS: FilterChoice[] = [
  { key: 'all', label: 'All' },
  { key: 'needs_you', label: 'Needs you' },
  { key: 'ami_handled', label: 'Ami handled' },
  { key: 'snoozed', label: 'Snoozed' },
  { key: 'done', label: 'Done' },
];

export function parseFilter(value: string | undefined): QueueFilter {
  const choice = FILTERS.find((filter) => filter.key === value);
  return choice ? choice.key : 'all';
}
