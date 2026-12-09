import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './site.css';

export const metadata: Metadata = {
  title: 'Pigeon',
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
      byte-for-byte the line buildWidgetSnippet hands customers — same src,
      same data-key, async and non-blocking. Site group only; the app, auth
      and /widget pages never load it. See docs/BUILD-NOTES.md. */}
      <script
        src="https://trypigeon.app/widget.js"
        data-key="7f11592842f84118bef0f5338f77fc56"
        async
      />
    </div>
  );
}
