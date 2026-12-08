import type { Metadata } from 'next';
import { DocPage } from '../_components/DocPage';

export const metadata: Metadata = {
  title: 'Pigeon terms',
};

/**
 * The terms page, drawn from visit.html's site-terms state, word for word
 * (P-8). The plans and prices here match Billing's: Fledgling free with 100
 * conversations a month and 2 seats, Flock $29 per seat a month with the
 * 14-day free trial, Airforce priced with you.
 */
export default function TermsPage() {
  return (
    <DocPage>
      <section className="cl-section">
        <div className="cl-column">
          <p className="pg-t-eyebrow">Terms</p>
          <h1 className="cl-h1">The short version.</h1>
          <p className="cl-line">
            What you get, what it costs, and how to leave. Last updated Dec 7, 2026.
          </p>
        </div>
      </section>
      <section className="cl-legal cl-section">
        <div className="cl-column">
          <h2 className="cl-entry-heading">Plans and prices</h2>
          <p className="cl-entry-text">
            Fledgling is $0: 100 conversations a month and 2 seats, with automatic pigeonholes and
            drafts from Ami that you send.
          </p>
          <p className="cl-entry-text">
            Flock is $29 per seat, monthly: unlimited conversations, flocks and Return flight, Ami
            with approval or on its own, and all six connectors.
          </p>
          <p className="cl-entry-text">
            Airforce is priced with you, for companies that need single sign-on, data residency,
            autonomy policies and an audit log. Let&apos;s talk.
          </p>
          <h2 className="cl-entry-heading">The free trial</h2>
          <p className="cl-entry-text">
            Every workspace can try Flock free for 14 days, once, with no card. Three days before
            the trial ends, the owner gets an email. If no card is added, the workspace goes back to
            Fledgling. Nothing is deleted and no message is lost.
          </p>
          <h2 className="cl-entry-heading">Canceling</h2>
          <p className="cl-entry-text">
            The workspace owner can cancel from Billing at any time. Flock runs to the end of the
            month you&apos;ve paid for, then the workspace moves to Fledgling. We don&apos;t charge
            for part of a month after you cancel.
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
