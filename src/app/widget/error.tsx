/**
 * The chat widget's error boundary (woc_er2): a render error in the iframe
 * lands here, built from the library EmptyState like every other boundary,
 * so a visitor sees a styled screen and the conversation can come back,
 * never bare HTML. The widget carries no inline styles (Q-1).
 */
'use client';

import { EmptyState } from '@design/components/EmptyState';
import { Button } from '@design/components/Button';

export default function WidgetError({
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
      Refresh to try again. Your message was not lost.
    </EmptyState>
  );
}
