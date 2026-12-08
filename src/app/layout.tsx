import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';
import { ShellFrame } from '../ui/shell/ShellFrame';

export const metadata: Metadata = {
  title: 'Pigeon',
};

/**
 * The root layout wraps every route in the signed-in app shell. The public
 * website and sign-in routes move under their own segment with a bare layout
 * when their package lands.
 */
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <ShellFrame>{children}</ShellFrame>
      </body>
    </html>
  );
}
