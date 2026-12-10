/**
 * The chat widget's error boundary (woc_er2): a render error in the iframe
 * lands here, built from the library EmptyState like every other boundary,
 * so a visitor sees a styled screen and the conversation can come back,
 * never bare HTML. R-1 (the outage's finding): the screen renders inside
 * the widget's own panel — header, close control — instead of a bare
 * EmptyState drawing over the host page, and the close control posts the
 * same message the chat's header posts (public/widget.js contract).
 */
'use client';

import { EmptyState } from '@design/components/EmptyState';
import { Button } from '@design/components/Button';
import { postCloseToHost } from './close-chat';

export default function WidgetError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <section
      className="pg-widget"
      aria-label="Chat not available"
      style={{
        height: '100%',
        width: '100%',
        maxWidth: '100%',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <div className="pg-widget-hd">
        {/* Same Close as the chat's own header (ChatWidgetFrame), so a
        visitor with a broken chat can dismiss the panel: the host launcher
        hides itself while the panel is open, and customer.html's states
        draw no close affordance — a build-owner-directed divergence. */}
        <button
          type="button"
          className="pg-widget-close"
          aria-label="Close chat"
          onClick={postCloseToHost}
        >
          ×
        </button>
        <b>Ami</b>
      </div>
      <EmptyState
        title="Something went wrong"
        titleAs="h1"
        actions={<Button onClick={() => reset()}>Refresh</Button>}
      >
        Refresh to try again. Your message was not lost.
      </EmptyState>
    </section>
  );
}
