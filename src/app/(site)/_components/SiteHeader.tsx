'use client';

import { useState } from 'react';
import { Brand } from '../../../../design/system/components/Brand';
import { buttonClass } from '../../../../design/system/components/Button';

/**
 * The website header, drawn from visit.html's .site-header in both variants.
 * Home anchors its links to page sections; the document pages (changelog,
 * privacy, terms, 404) link back to the product. Signed in, every account
 * action collapses into one "Open Pigeon" button (P-3).
 *
 * The menu button and its sheet are the phone navigation (P-5): at 390 px the
 * link row is hidden and the sheet opens over the page.
 */
type SiteHeaderVariant = 'home' | 'doc';

export interface SiteHeaderProps {
  variant: SiteHeaderVariant;
  /** Marks the changelog link with aria-current on /changelog. */
  current?: 'changelog';
  signedIn?: boolean;
}

export function SiteHeader({ variant, current, signedIn = false }: SiteHeaderProps) {
  const [open, setOpen] = useState(false);

  const links: ReadonlyArray<{ href: string; label: string; current?: boolean }> =
    variant === 'home'
      ? [
          { href: '#how', label: 'How it works' },
          { href: '#flocks', label: 'Flocks' },
          { href: '#ami', label: 'Meet Ami' },
          { href: '#connectors', label: 'Connectors' },
          { href: '#team', label: 'Team' },
          { href: '/changelog', label: 'Changelog' },
          { href: '#pricing', label: 'Pricing' },
        ]
      : [
          { href: '/', label: 'Product' },
          { href: '/changelog', label: 'Changelog', current: current === 'changelog' },
        ];

  const account =
    signedIn === true ? (
      <a className={buttonClass('primary')} href="/inbox/all">
        Open Pigeon
      </a>
    ) : (
      <>
        <a href="/sign-in">Sign in</a>
        <a className={buttonClass('primary')} href="/sign-in?intent=start">
          Start free
        </a>
      </>
    );

  return (
    <div className="site-header">
      <header>
        <nav aria-label="Main" data-open={open ? 'true' : undefined}>
          <Brand surface="on-paper" href={variant === 'home' ? '#top' : '/'} />
          <div className="site-header-links">
            {links.map((link) => (
              <a
                href={link.href}
                key={link.label}
                aria-current={link.current === true ? 'page' : undefined}
              >
                {link.label}
              </a>
            ))}
            {account}
          </div>
          <button
            type="button"
            className="pg-btn pg-btn--secondary site-header-menu"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {open ? 'Close' : 'Menu'}
          </button>
          <div className="site-header-sheet" hidden={!open}>
            {links.map((link) => (
              <a
                href={link.href}
                key={link.label}
                aria-current={link.current === true ? 'page' : undefined}
                onClick={() => {
                  // Section anchors land under the fixed sheet, so close it
                  // before the browser scrolls; route links navigate anyway.
                  if (link.href.startsWith('#')) setOpen(false);
                }}
              >
                {link.label}
              </a>
            ))}
            {account}
          </div>
        </nav>
      </header>
    </div>
  );
}
