/**
 * Where delivery failures surface (woc_feedbackDeliv1: "log failures to
 * Sentry"). The repo does not carry a Sentry SDK or DSN yet — src/env.ts has
 * no SENTRY_DSN and package.json no dependency — so the failure lands in the
 * server logs under the [feedback-delivery] prefix. This function is the
 * single seam: when the error-tracking package is wired in, its
 * captureException call goes here and every delivery failure reports itself.
 */
export function reportFeedbackDeliveryFailure(
  destination: 'github' | 'slack' | 'delivery',
  noteId: string,
  error: unknown,
): void {
  console.error(
    `[feedback-delivery] ${destination} delivery failed for note ${noteId}` +
      '— the note is saved and submission succeeded:',
    error,
  );
}
