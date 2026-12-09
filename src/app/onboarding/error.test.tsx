/**
 * The onboarding error boundary rendered server-side like the other UI
 * tests: structure and words are what can drift. The reset affordance is
 * pinned so a broken step always offers the retry (woc_er2).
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

import OnboardingError from './error';

const boom = Object.assign(new Error('render failed'), { digest: 'd1g3st' });

describe('onboarding error boundary', () => {
  it('names the failure and offers Refresh, without the digest or cause', () => {
    const html = renderToStaticMarkup(<OnboardingError error={boom} reset={() => {}} />);
    expect(html).toContain('Something went wrong');
    expect(html).toContain('Refresh to try again. Nothing you did was lost.');
    expect(html).toContain('data-testid="reset"');
    expect(html).not.toContain('d1g3st');
    expect(html).not.toContain('render failed');
  });

  it('renders the reset affordance without firing it', () => {
    let retried = false;
    renderToStaticMarkup(
      <OnboardingError
        error={boom}
        reset={() => {
          retried = true;
        }}
      />,
    );
    expect(retried).toBe(false);
  });
});
