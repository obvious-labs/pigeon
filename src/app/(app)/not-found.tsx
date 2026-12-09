/**
 * The app route group's 404 (Q-8): an app address that does not exist lands
 * here, wrapped in the (app) layout, so the words render inside the signed-in
 * shell, never the marketing 404. The words are the answer prototype's
 * app-not-found state, word for word.
 */
import { EmptyState } from '@design/components/EmptyState';
import { buttonClass } from '@design/components/Button';

export default function AppNotFound() {
  return (
    <EmptyState
      title="That page isn’t here"
      titleAs="h1"
      actions={
        <a className={buttonClass('primary')} href="/inbox/all">
          Back to the inbox
        </a>
      }
    >
      The link may be old, or the page was moved.
    </EmptyState>
  );
}
