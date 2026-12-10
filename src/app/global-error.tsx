/**
 * The root error boundary for errors the (app) boundary cannot catch: a
 * failure in the root layout or the shell itself renders nothing of the
 * app, so this owns its own html and body and must stay self-contained
 * (no design-system imports, no shell markup), with the barest inline
 * styling so no failure lands on bare HTML (woc_er2). The digest is the id
 * the server logs under; the words never guess the cause. Go to sign in
 * gives a way back when the session itself is the casualty.
 */
'use client';

export default function GlobalError({
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'grid',
          placeItems: 'center',
          fontFamily: 'system-ui, sans-serif',
          color: '#15171C',
        }}
      >
        <main style={{ textAlign: 'center', padding: '24px' }}>
          <h1 style={{ fontSize: '1.25rem', margin: '0 0 8px' }}>Something went wrong</h1>
          <p style={{ margin: '0 0 16px', color: '#555' }}>
            Pigeon hit an unexpected error. Nothing was changed. Try again.
          </p>
          <button
            type="button"
            onClick={() => retry()}
            style={{
              padding: '10px 16px',
              borderRadius: '8px',
              border: '1px solid #15171C',
              background: '#15171C',
              color: '#fff',
              cursor: 'pointer',
              marginRight: '8px',
            }}
          >
            Try again
          </button>
          <a
            href="/sign-in"
            style={{
              padding: '10px 16px',
              borderRadius: '8px',
              border: '1px solid #15171C',
              color: '#15171C',
              textDecoration: 'none',
            }}
          >
            Go to sign in
          </a>
        </main>
      </body>
    </html>
  );
}
