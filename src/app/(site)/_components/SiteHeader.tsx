'use client';

import { useEffect, useRef, useState } from 'react';
import { Brand } from '@design/components/Brand';
import { buttonClass } from '@design/components/Button';
import { GITHUB_URL, repoIsPublic } from '../links';

/**
 * The website header, drawn from visit.html's .site-header in both variants.
 * Home anchors its links to page sections; the document pages (changelog,
 * privacy, terms, 404) link back to the product. Both link to the code on
 * GitHub (the open-source launch, P-1). Signed in, every account
 * action collapses into one "Open Pigeon" button (P-3).
 *
 * The bar always shows Docs and the account actions (Sign in and Start free,
 * or Open Pigeon), then the Menu button. Every other link lives in the
 * sheet the button opens over the page, at every width (P-5): one menu,
 * the same on a desk and in a hand, and no row of links to wrap.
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
  const navRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  // The close paths mirror design/system/components/Menu.tsx: while the
  // sheet is open, Escape or a pointer-down outside the nav closes it, and
  // every close path returns focus to the Menu button.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    const onPointerDown = (event: PointerEvent) => {
      if (navRef.current?.contains(event.target as Node) === false) setOpen(false);
    };
    // While open at phone width the nav itself is the fixed full-viewport
    // backdrop, so a tap on the blank sheet background targets the nav
    // element, not something outside it; closing on the click's capture
    // phase lets the tap die on the backdrop, so the page underneath (only
    // uncovered after the close) is never triggered by it.
    const onClick = (event: MouseEvent) => {
      if (event.target !== navRef.current) return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    };
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('click', onClick, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('click', onClick, true);
    };
  }, [open]);
  const wasOpenRef = useRef(false);
  useEffect(() => {
    if (wasOpenRef.current && !open) menuButtonRef.current?.focus();
    wasOpenRef.current = open;
  }, [open]);

  // The repo is private until launch: the GitHub link renders only once
  // NEXT_PUBLIC_REPO_IS_PUBLIC is set (src/env.ts), so no visitor sees a 404.
  const allLinks: ReadonlyArray<{ href: string; label: string; current?: boolean }> =
    variant === 'home'
      ? [
          { href: '#how', label: 'How it works' },
          { href: '#flocks', label: 'Flocks' },
          { href: '#ami', label: 'Meet Ami' },
          { href: '#connectors', label: 'Connectors' },
          { href: '#open-source', label: 'Open source' },
          { href: '#pricing', label: 'Pricing' },
          { href: '#questions', label: 'Questions' },
          { href: '/changelog', label: 'Changelog' },
          { href: GITHUB_URL, label: 'GitHub' },
        ]
      : [
          { href: '/', label: 'Product' },
          { href: '/changelog', label: 'Changelog', current: current === 'changelog' },
          { href: GITHUB_URL, label: 'GitHub' },
        ];
  const links = repoIsPublic() ? allLinks : allLinks.filter((link) => link.href !== GITHUB_URL);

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
        <nav aria-label="Main" ref={navRef} data-open={open ? 'true' : undefined}>
          <Brand surface="on-paper" href={variant === 'home' ? '#top' : '/'} />
          <div className="site-header-links">
            <a href="/docs">Docs</a>
            {account}
          </div>
          <button
            type="button"
            ref={menuButtonRef}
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
            <a href="/docs">Docs</a>
            {account}
          </div>
        </nav>
      </header>
    </div>
  );
}
