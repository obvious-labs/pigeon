'use client';

import { Suspense, use, type ReactNode } from 'react';

import type { ShellSidebarCounts } from './navigation';

/** The live counts, or the promise for them once the layout streams them. */
export type ShellCountsValue = ShellSidebarCounts | Promise<ShellSidebarCounts> | undefined;

/**
 * Unwraps the shell's streamed counts (OD10-08) inside its Suspense
 * boundary. The promise the layout created resolves HERE, not in the
 * layout's render, so the page's own content streams while the sidebar
 * finishes its reads. A plain value — the shell previews — resolves
 * without suspending.
 */
function CountsUnwrap({
  counts,
  children,
}: {
  counts: ShellCountsValue;
  children: (counts?: ShellSidebarCounts) => ReactNode;
}) {
  const resolved = use(counts instanceof Promise ? counts : Promise.resolve(counts));
  return <>{children(resolved)}</>;
}

export function ShellCountsSlot({
  counts,
  fallback,
  children,
}: {
  counts: ShellCountsValue;
  fallback: ReactNode;
  children: (counts?: ShellSidebarCounts) => ReactNode;
}) {
  return (
    <Suspense fallback={fallback}>
      <CountsUnwrap counts={counts}>{children}</CountsUnwrap>
    </Suspense>
  );
}
