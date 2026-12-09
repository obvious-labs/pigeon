/**
 * The public site's error boundary (woc_er2): a render error on the
 * marketing site, changelog, privacy or terms lands here inside the site
 * chrome (the layout keeps rendering), never on bare HTML. The site reads
 * nothing from the database (P-2), so the reset retries the segment alone.
 */
'use client';

import { EmptyState } from '@design/components/EmptyState';
import { Button } from '@design/components/Button';

export default function SiteError({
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
