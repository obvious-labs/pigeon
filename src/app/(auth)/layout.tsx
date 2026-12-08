import type { ReactNode } from 'react';
import './sign-in.css';

/**
 * Bare layout for the sign-in route group: the first-run prototype's sign-in
 * screen owns its chrome, renders no shell markup, and reads nothing from the
 * database (T1 P-1, T2). Public pages live in the (site) group; signed-in app
 * pages in (app) — this group belongs to neither (PR #14's split).
 */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return children;
}
