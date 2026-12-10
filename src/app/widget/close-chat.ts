/**
 * The widget's Close contract with the host page (C-6): the embed script's
 * launcher listens for this and returns. Standing alone (never embedded),
 * there is no parent to tell. Shared by the chat's header and the error
 * screen, so every widget state closes the same way (R-1).
 */
const CLOSE_MESSAGE = 'pigeon-widget:close';

export function postCloseToHost(): void {
  if (window.parent === window) return;
  window.parent.postMessage(CLOSE_MESSAGE, new URL(document.referrer, window.location.href).origin);
}
