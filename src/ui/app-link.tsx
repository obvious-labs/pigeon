'use client';

import NextLink from 'next/link';
import type { ReactNode } from 'react';

import { SlotLinkProvider } from '@design/components/slot-link';

/**
 * The app's link-slot wiring (OD10-07): the design system renders its links
 * through the slot; this provider injects next/link, so every in-app link
 * client-navigates instead of reloading the document. Provided from src/ui
 * because the design system imports no app code by boundary rule.
 */
export function AppLinkProvider({ children }: { children: ReactNode }) {
  return <SlotLinkProvider link={NextLink}>{children}</SlotLinkProvider>;
}
