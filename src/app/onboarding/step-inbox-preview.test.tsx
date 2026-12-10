import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import {
  MAIL_PREVIEW_EMPTY,
  MAIL_PREVIEW_FAILED,
  MAIL_PREVIEW_LOOKING,
  RecentMailPreview,
  type MailPreviewState,
} from './step-inbox-preview';

/**
 * The step-1 past-mail preview's states (the hardcoded-samples defect,
 * 2026-12-09): the list renders what the mailbox fetch returned, or the
 * honest state when it returned nothing or failed — never the prototype's
 * placeholder rows. The same static-render pattern as the shell's
 * structural tests: renderToStaticMarkup and read the markup.
 */

const READY: MailPreviewState = {
  phase: 'ready',
  rows: [
    {
      id: 'thread-1',
      sender: 'Nell Abara',
      subject: 'Dark mode, please',
      receivedAt: '2026-11-12T10:32:00.000Z',
    },
    {
      id: 'thread-2',
      sender: 'viktor@tidewater.example',
      subject: 'Changing our renewal terms',
      receivedAt: 'not a date',
    },
  ],
};

function markup(state: MailPreviewState): string {
  return renderToStaticMarkup(<RecentMailPreview state={state} />);
}

describe('RecentMailPreview', () => {
  it('renders the fetched rows with the prototype\u2019s anatomy: b sender, span subject, small time', () => {
    const html = markup(READY);
    expect(html).toContain('<b>Nell Abara</b>');
    expect(html).toContain('<span>Dark mode, please</span>');
    // A real timestamp renders in the prototype's shape.
    expect(html).toContain('Nov 12, 10:32 AM');
    // The row classes are the prototype's row anatomy.
    expect(html).toContain('class="ob-samples-list ob-history-preview"');
    expect(html).toContain('class="ob-sample"');
    expect(html).toContain('class="ob-sample-words"');
    expect(html).toContain('class="pg-t-meta"');
  });

  it('shows no time for an unparseable date rather than an invented one', () => {
    const html = markup(READY);
    expect(html).toContain('<b>viktor@tidewater.example</b>');
    expect(html).not.toContain('Invalid Date');
  });

  it('says honestly when the mailbox has no recent messages', () => {
    const html = markup({ phase: 'ready', rows: [] });
    expect(html).toContain(MAIL_PREVIEW_EMPTY);
    expect(html).not.toContain('Nell Abara');
  });

  it('says honestly when the read failed', () => {
    const html = markup({ phase: 'failed' });
    expect(html).toContain(MAIL_PREVIEW_FAILED.title);
    expect(html).toContain(MAIL_PREVIEW_FAILED.words);
    expect(html).not.toContain('Nell Abara');
  });

  it('says what it is doing while it looks, which is also the server render', () => {
    const html = markup({ phase: 'loading' });
    expect(html).toContain(MAIL_PREVIEW_LOOKING);
  });

  it('carries no hardcoded sample rows in the connected step\u2019s source (regression: the Bird Seed rows on production)', () => {
    // The defect's shape: literal placeholder JSX ("Desmond Ijeoma",
    // "Nell Abara / I was charged twice this month") inside the component.
    // The guard reads both files the connected state is built from.
    for (const file of ['step-inbox.tsx', 'step-inbox-preview.tsx']) {
      const source = readFileSync(new URL(`./${file}`, import.meta.url), 'utf8');
      expect(source, file).not.toContain('Desmond');
      expect(source, file).not.toContain('Invoice export shows the wrong total');
      expect(source, file).not.toContain('I was charged twice this month');
    }
  });
});
