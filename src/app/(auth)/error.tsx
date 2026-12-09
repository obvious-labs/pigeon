/**
 * The sign-in and join route group's error boundary (woc_er2): a render or
 * data error on either signed-out screen lands here instead of the
 * framework's unstyled crash. The group's layout is bare, so this renders
 * on its own; the reset retries the segment.
 */
'use client';

import { EmptyState } from '@design/components/EmptyState';
import { Button } from '@design/components/Button';

export default function AuthError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <EmptyState
      title="Something went wrong"
      titleAs="h1"
      actions={<Button onClick={() => reset()}>Refresh</Button>}
    >
      Refresh to try again. Nothing you did was lost.
    </EmptyState>
  );
}
