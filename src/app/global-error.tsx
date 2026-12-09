/**
 * The root error boundary for errors the (app) boundary cannot catch: a
 * failure in the root layout or the shell itself renders nothing of the
 * app, so this owns its own html and body and must stay self-contained
 * (no design-system imports, no shell markup). The digest is the id the
 * server logs under; the words never guess the cause.
 */
'use client';

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body>
        <h1>Something went wrong</h1>
        <p>Pigeon hit an unexpected error. Nothing was changed. Try again.</p>
        <button onClick={() => reset()}>Try again</button>
      </body>
    </html>
  );
}
