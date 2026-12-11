/**
 * The Ami screen's client-side zone resolution, kept as a re-export: the
 * helper itself is layer-neutral and lives in @/core/shared/viewer-zone,
 * where any client leaf that re-renders clocks after mount can share it.
 */
export { browserViewerZone } from '@/core/shared/viewer-zone';
