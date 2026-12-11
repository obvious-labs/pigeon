/**
 * The security event data the edges may see, re-exported through core:
 * app and features reach the data layer only through core, never by
 * importing src/data-access directly (the boundary rule).
 */
export { listSecurityEvents, type SecurityEventRow } from '@/data-access/security-events';
export { ActivityCursorInput, nextActivityCursor } from '@/data-access/activity-paging';
