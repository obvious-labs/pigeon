/**
 * The queue rows' status chips and their Chip tones, as the prototype
 * draws them: a draft waits in violet, Ami's own replies in green, a
 * person's reply reads neutral and the untouched default is the solid
 * Needs you.
 */
import type { ChipTone } from '../../../design/system/components/Chip';
import type { StatusChip } from '@/core/conversations/rows';

const TONES: Record<StatusChip, ChipTone> = {
  'Ami drafted': 'violet',
  'Sent by Ami': 'green',
  'Needs you': 'solid',
  'Sent by Wren': 'neutral',
};

export function chipToneFor(chip: StatusChip): ChipTone {
  return TONES[chip];
}
