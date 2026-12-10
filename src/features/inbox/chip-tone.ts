/**
 * The queue rows' status chips and their Chip tones, as the prototype
 * draws them: a draft waits in violet, Ami's own replies in green, a
 * person's reply reads neutral — whoever that person is (U-21: "Sent by
 * Wren", "Sent by Imani", ...) — and the untouched default is the solid
 * Needs you.
 */
import type { ChipTone } from '@design/components/Chip';
import type { StatusChip } from '@/core/conversations/rows';

export function chipToneFor(chip: StatusChip): ChipTone {
  if (chip === 'Ami drafted') {
    return 'violet';
  }
  if (chip === 'Sent by Ami') {
    return 'green';
  }
  // AL-7: a holding line is Ami's voice but a step back — its own tone,
  // so a handoff never wears the green of a send.
  if (chip === 'Ami stepped back') {
    return 'orange';
  }
  if (chip === 'Needs you') {
    return 'solid';
  }
  return 'neutral';
}
