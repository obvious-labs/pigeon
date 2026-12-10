import type { Metadata } from 'next';
import { DocPage } from '../_components/DocPage';

export const metadata: Metadata = {
  title: 'Privacy · Pigeon',
};

/** The privacy page, drawn from visit.html's site-privacy state (P-8), plus the AI-key and self-hosting sections of the open-source launch. */
export default function PrivacyPage() {
  return (
    <DocPage>
      <section className="cl-section">
        <div className="cl-column">
          <p className="pg-t-eyebrow">Privacy</p>
          <h1 className="cl-h1">Your data, plainly.</h1>
          <p className="cl-line">
            What Pigeon keeps, why it keeps it, and how to make it go away. Last updated Dec 9,
            2026.
          </p>
        </div>
      </section>
      <section className="cl-legal cl-section">
        <div className="cl-column">
          <h2 className="cl-entry-heading">What Pigeon keeps</h2>
          <p className="cl-entry-text">
            The accounts of the people on your team: their names, email addresses and what they do
            in the workspace.
          </p>
          <p className="cl-entry-text">
            Your customers&apos; messages: every email, chat and Slack message that reaches your
            workspace, and the replies your team and Ami send.
          </p>
          <p className="cl-entry-text">
            What your connectors let it read: issues from GitHub, payments and plans from Stripe,
            pages from Notion, and the mail and channels you point at Pigeon. It reads only what you
            connect, and you can disconnect any of them at any time.
          </p>
          <p className="cl-entry-text">
            If you add your own AI key: the key itself, used only to run Ami for your workspace.
            Remove it and it&apos;s gone.
          </p>
          <h2 className="cl-entry-heading">What we use it for</h2>
          <p className="cl-entry-text">
            Your customers&apos; data is used only to run your workspace: to sort messages, draft
            replies and tell people when their fix ships. It is never used to train models, and it
            is never sold.
          </p>
          <h2 className="cl-entry-heading">Where Ami sends your messages</h2>
          <p className="cl-entry-text">
            To sort and draft, Ami sends a message&apos;s text to an AI model. Without your own key,
            that is the model we provide. With your own key, it is the provider you chose, under
            your agreement with them.
          </p>
          <h2 className="cl-entry-heading">Running Pigeon yourself</h2>
          <p className="cl-entry-text">
            This page covers trypigeon.app. If you deploy Pigeon to your own Vercel account, your
            data stays there and never reaches us.
          </p>
          <h2 className="cl-entry-heading">Gmail data</h2>
          <p className="cl-entry-text">
            When you connect Gmail, Pigeon reads it only to sort your mail and draft replies. Data
            obtained through Google&apos;s restricted Gmail scopes is never used to develop,
            improve, or train any generalized AI or machine learning model, is never sold, and is
            never used for advertising.
          </p>
          <p className="cl-entry-text">
            A person reads a Gmail message only when your team hands the conversation over, such as
            when a teammate takes over a reply.
          </p>
          <h2 className="cl-entry-heading">How long we keep it</h2>
          <p className="cl-entry-text">
            For as long as your workspace is open. Messages stay until your team deletes them or
            deletes the workspace. When a workspace is deleted, everything in it is erased within 30
            days, backups included.
          </p>
          <h2 className="cl-entry-heading">Deleting a workspace</h2>
          <p className="cl-entry-text">
            The workspace owner writes to{' '}
            <a href="mailto:privacy@trypigeon.app">privacy@trypigeon.app</a> from the owner&apos;s
            email address. We confirm by reply, then delete the workspace, its accounts, its
            messages and its connector data.
          </p>
          <h2 className="cl-entry-heading">Questions</h2>
          <p className="cl-entry-text">
            Write to <a href="mailto:privacy@trypigeon.app">privacy@trypigeon.app</a>. A person
            reads every message and answers within two working days.
          </p>
        </div>
      </section>
    </DocPage>
  );
}
