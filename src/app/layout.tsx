import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { Analytics } from '@vercel/analytics/next';

import { getEnv } from '@/env';

import './globals.css';

export const metadata: Metadata = {
  // Open Graph images must resolve absolutely for social scrapers, so the
  // base is the validated app URL (src/env.ts, the one process.env reader).
  metadataBase: new URL(getEnv().appUrl),
  //: every page's title composes through this template; pages set
  // their own plain titles, the default covers pages that set none.
  title: {
    template: '%s · Pigeon',
    default: 'Pigeon',
  },
  // The demo/social card: public/og.png, 1200x630, from the design
  // system's tokens and fonts (source: scripts/og-card.html).
  openGraph: {
    images: [{ url: '/og.png', width: 1200, height: 630 }],
  },
  twitter: {
    card: 'summary_large_image',
  },
};

/**
 * The root layout is deliberately bare: html and body only, plus the global
 * stylesheets. Route groups own their chrome — (app) renders the signed-in
 * shell, (site) renders the public site — so nothing from the signed-in app
 * reaches the DOM or accessibility tree of a public page, and public pages
 * depend on no app data (T1 P-1, P-2).
 */
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
