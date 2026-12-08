/**
 * Pigeonhole display helpers. The marker colors live in the shell's
 * navigation (the one slug-to-marker map), so the sidebar and the queue
 * rows can never disagree.
 */
import { markerForSlug } from '@/ui/shell/navigation';
import type { MarkerKind } from '../../../design/system/components/Marker';

export function markerForHole(nameKey: string): MarkerKind {
  return markerForSlug(nameKey);
}
