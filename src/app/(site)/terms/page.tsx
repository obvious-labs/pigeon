import type { Metadata } from 'next';
import { DocPage } from '../_components/DocPage';
import { GITHUB_URL, repoIsPublic } from '../links';

export const metadata: Metadata = {
  title: 'Terms · Pigeon',
};

/**
 * The terms page, drawn from visit.html's site-terms state (P-8). The plans
 * here match the home page's pricing section (P-7): Hosted free with 100
 * conversations a month on Pigeon's model and unlimited with your own key,
 * Self-hosted under the open-source license. There is no paid plan.
 */
export default function TermsPage() {
  return (
    <DocPage>
      <section className="cl-section">
        <div className="cl-column">
          <p className="pg-t-eyebrow">Terms</p>
          <h1 className="cl-h1">The short version.</h1>
          <p className="cl-line">
            What you get, what it costs, and how to leave. Last updated Dec 9, 2026.
          </p>
        </div>
      </section>
      <section className="cl-legal cl-section">
        <div className="cl-column">
          <h2 className="cl-entry-heading">Plans and prices</h2>
          <p className="cl-entry-text">
            Hosted is free: unlimited seats, every feature and all six connectors. Ami handles 100
            conversations a month on our AI model, and as many as you like once you add your own AI
            key. Past 100 without a key, every message still arrives; Ami waits until the count
            starts again on the first of the month.
          </p>
          <p className="cl-entry-text">
            Self-hosted is free forever. These terms cover the hosted service at trypigeon.app; if
            you run Pigeon yourself, the open-source license on{' '}
            {repoIsPublic() ? <a href={GITHUB_URL}>GitHub</a> : 'GitHub'} is what applies.
          </p>
          <h2 className="cl-entry-heading">Your own AI key</h2>
          <p className="cl-entry-text">
            When you add your own key, your AI provider bills you directly for Ami&apos;s work,
            under your agreement with them. We never mark it up. We use the key only to run Ami for
            your workspace, and you can remove it at any time.
          </p>
          <h2 className="cl-entry-heading">Leaving</h2>
          <p className="cl-entry-text">
            You can stop using Pigeon at any time. There is nothing to cancel and nothing to pay.
            The workspace owner can ask us to delete the workspace and everything in it, as the{' '}
            <a href="/privacy">Privacy</a> page explains.
          </p>
          <h2 className="cl-entry-heading">Fair use</h2>
          <p className="cl-entry-text">
            Unlimited means unlimited for a real support team. Don&apos;t use Pigeon to send bulk
            mail or messages nobody asked for, and don&apos;t try to get into a workspace that
            isn&apos;t yours. If something looks wrong, we&apos;ll write to the owner before we do
            anything.
          </p>
          <h2 className="cl-entry-heading">Your data is yours</h2>
          <p className="cl-entry-text">
            Your team owns its workspace and everything in it. We use it only to run Pigeon for you,
            as the <a href="/privacy">Privacy</a> page says, and you can ask us to delete it at any
            time.
          </p>
          <h2 className="cl-entry-heading">Questions</h2>
          <p className="cl-entry-text">
            Write to <a href="mailto:hello@trypigeon.app">hello@trypigeon.app</a>. A person answers.
          </p>
        </div>
      </section>
    </DocPage>
  );
}
