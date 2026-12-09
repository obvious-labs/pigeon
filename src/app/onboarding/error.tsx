/**
 * Onboarding's error boundary (woc_er2): a render error in the setup wizard
 * lands here instead of the framework's unstyled crash. Nothing the
 * workspace owns is lost mid-setup; the reset retries the step.
 */
'use client';

import { EmptyState } from '@design/components/EmptyState';
import { Button } from '@design/components/Button';

export default function OnboardingError({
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
