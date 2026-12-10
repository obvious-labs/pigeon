/**
 * The app route group's error boundary (W-63's render half, Q-11's words):
 * a render or data error in any (app) page lands here instead of the
 * framework's unstyled crash, inside the signed-in shell (the layout keeps
 * rendering around this boundary). The retry re-runs the segment's data —
 * Next 16's `retry()` refetches where `reset()` only re-rendered, so the
 * button actually clears the failure (OD10-06). The prototype's words and
 * the one thing to do, never the digest or cause.
 */
'use client';

import { EmptyState } from '@design/components/EmptyState';
import { Button } from '@design/components/Button';
import { SCREEN_FAILED } from '@/core/shared/error-words';

export default function AppError({
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <EmptyState
      title={SCREEN_FAILED.title}
      titleAs="h1"
      actions={<Button onClick={() => retry()}>{SCREEN_FAILED.action}</Button>}
    >
      {SCREEN_FAILED.words}
    </EmptyState>
  );
}
