import type { Metadata } from 'next';
import { chipClass } from '@design/components/Chip';
import { buttonClass } from '@design/components/Button';
import { CHANGELOG_ENTRIES, changelogDate } from '../changelog-entries';
import { DocPage } from '../_components/DocPage';
import { Screen } from '../_components/Screen';
import { getDb } from '@/db';
import { loadNestLeaderLine } from '@/core/connectors/page';

export const metadata: Metadata = {
  title: 'Changelog · Pigeon',
};

/** The vote counts the "Next up" line quotes are real (CK-3); a fresh read
 * at most every five minutes keeps the public page cheap. */
export const revalidate = 300;

/**
 * The changelog, drawn from visit.html's site-changelog state, word for word
 * (P-4). The entries come from changelog-entries.ts, newest first; the page
 * is the same signed in or out and nothing here is editable from the app.
 */
export default async function ChangelogPage() {
  const nestLine = await loadNestLeaderLine(await getDb());
  return (
    <DocPage current="changelog">
      <section className="cl-section">
        <div className="cl-column">
          <p className="pg-t-eyebrow">Changelog</p>
          <h1 className="cl-h1">What landed.</h1>
          <p className="cl-line">
            Everything we&apos;ve shipped, newest first. Most of it started as a message from one of
            you, and we say which.
          </p>
        </div>
      </section>
      <section className="cl-entries cl-section">
        <div className="cl-column">
          {CHANGELOG_ENTRIES.map((entry, index) => (
            <article
              className={[
                'cl-entry',
                index === 0 ? 'cl-entry--first' : '',
                index === CHANGELOG_ENTRIES.length - 1 ? 'cl-entry--last' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              key={`${entry.date}:${entry.heading}`}
            >
              <p className="cl-entry-date">
                <time dateTime={entry.date}>{changelogDate(entry.date)}</time>
              </p>
              <div className="cl-entry-body">
                <span
                  className={
                    entry.label === 'Fixed'
                      ? `${chipClass('solid')}`
                      : `${chipClass('neutral')} pg-chip--new`
                  }
                >
                  {entry.label}
                </span>
                <h2 className="cl-entry-heading">{entry.heading}</h2>
                <p className="cl-entry-text">{entry.text}</p>
                {entry.screen && (
                  <div className="cl-entry-screen">
                    <Screen
                      frameHeight={entry.screen.frameHeight}
                      label={entry.screen.label}
                      src={entry.screen.src}
                      view={entry.screen.view}
                    />
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      </section>
      <section className="cl-section">
        <div className="cl-panel">
          <div className="cl-panel-copy">
            <p className="cl-eyebrow-on-ink pg-t-eyebrow">Next up</p>
            <h2 className="cl-panel-heading">You decide what lands next.</h2>
            <p className="cl-panel-line">{nestLine}</p>
          </div>
          <a className={buttonClass('primary', 'lg')} href="/#connectors">
            See what&apos;s in the nest
          </a>
        </div>
      </section>
    </DocPage>
  );
}
