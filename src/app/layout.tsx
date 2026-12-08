import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'Pigeon',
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
      <body>{children}</body>
    </html>
  );
}
