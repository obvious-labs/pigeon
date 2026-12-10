import type { ReactNode } from 'react';

/**
 * The app shell's full-page container (S-4): a plain column filling
 * shell-main, for pages that draw their own document-style content — the
 * 404's NotFound — whose sheet supplies the width, spacing and words. The
 * shell owns the frame; the page owns the sheet.
 */
export function PageShell({ children }: { children: ReactNode }) {
  return <div className="shell-page">{children}</div>;
}
