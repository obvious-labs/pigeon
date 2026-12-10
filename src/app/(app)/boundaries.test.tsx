/**
 * The (app) error and loading boundaries (OD4-13's boundary half),
 * rendered server-side like the other UI tests: no DOM, no browser —
 * structure and words are what can drift. The words are the prototype's
 * kind voice; the reset affordance is pinned so a broken screen always
 * offers the retry.
 */
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('@design/components/Button', () => ({
  Button: ({ onClick, children }: { onClick?: () => void; children: ReactNode }) => (
    <button type="button" data-testid="reset" onClick={onClick}>
      {children}
    </button>
  ),
}));

import AppError from './error';
import AppLoading from './loading';
import { SCREEN_FAILED } from '@/core/shared/error-words';

const boom = Object.assign(new Error('render failed'), { digest: 'd1g3st' });

describe('(app) error boundary', () => {
  it('names the failure with the pattern words and offers the one action, without the digest or cause', () => {
    const html = renderToStaticMarkup(<AppError error={boom} retry={() => {}} />);
    expect(html).toContain(SCREEN_FAILED.title);
    expect(html).toContain(SCREEN_FAILED.words);
    expect(html).toContain(SCREEN_FAILED.action);
    expect(html).not.toContain('d1g3st');
    expect(html).not.toContain('render failed');
  });

  it('renders the reset affordance without firing it', () => {
    let retried = false;
    const html = renderToStaticMarkup(
      <AppError
        error={boom}
        retry={() => {
          retried = true;
        }}
      />,
    );
    expect(html).toContain(SCREEN_FAILED.action);
    expect(retried).toBe(false);
  });
});

describe('(app) loading boundary', () => {
  it('announces the load politely', () => {
    const html = renderToStaticMarkup(<AppLoading />);
    expect(html).toContain('role="status"');
    expect(html).toContain('Loading');
  });
});
