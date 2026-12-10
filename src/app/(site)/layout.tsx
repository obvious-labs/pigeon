import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './site.css';

export const metadata: Metadata = {
  // AL-8: absolute, not plain — a plain title here composes through the
  // root template and the home tab reads "Pigeon · Pigeon". Same shape as
  // the #210 404 fix: the pinned words bypass the template.
  title: { absolute: 'Pigeon' },
  description:
    'Pigeon sorts every customer message into the right pigeonhole, drafts the answer, and tells people the moment their fix ships.',
};

/**
 * Bare layout for the public website (visit track). The signed-in app keeps
 * its own shell; this group is the marketing site, changelog, privacy and
 * terms. Every page here is server-rendered and reads nothing from the
 * database, so the site stays up when the app and its providers are down (P-2).
 */
export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <div className="cl-page site-page">
      {children}
      {/* Dogfooding (todo_zapZGUtF): the build owner's own widget launcher,
      the line buildWidgetSnippet hands customers — same src, same
      attributes, async and non-blocking. Key is the Trypigeon workspace's
      chat_widget connector (created via the connector's normal connect
      flow), so dogfood chats land in the team's own workspace, not the
      Bird Seed demo. Site group only; the app, auth and /widget pages
      never load it. See docs/BUILD-NOTES.md. */}
      <script
        src="https://trypigeon.app/widget.js"
        data-key="dc0bfbac0aaf4ee28ba8a23d65bd1d4d"
        async
      />
    </div>
  );
}
