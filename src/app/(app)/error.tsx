/**
 * The app route group's error boundary (W-63's render half): a render or
 * data error in any (app) page lands here instead of the framework's
 * unstyled crash, inside the signed-in shell. The reset retries the
 * segment; the prototype's kind voice, not an alarm.
 */
'use client';

import { EmptyState } from '@design/components/EmptyState';
import { Button } from '@design/components/Button';

export default function AppError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <EmptyState
      title="Something went wrong"
      titleAs="h1"
      role="alert"
      actions={<Button onClick={() => reset()}>Try again</Button>}
    >
      The screen did not load. Nothing was changed. Try again.
    </EmptyState>
  );
}
