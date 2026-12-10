'use client';

/**
 * The link slot (OD10-07): design-system links render a raw `<a>` — the
 * design system imports no app code, so it cannot import next/link itself.
 * The app provides its link component (next/link) through this context from
 * `src/ui`, and every design-system link — Link, SideItem, the conversation
 * row, the queue's pills — routes through it. Where no provider is mounted
 * (stories, previews), SlotLink renders the plain anchor as before, so the
 * design system stands alone.
 */
import { createContext, useContext, type AnchorHTMLAttributes, type ComponentType, type ReactNode } from 'react';

export type SlotLinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & { href: string };
export type SlotLinkComponent = ComponentType<SlotLinkProps>;

const SlotLinkContext = createContext<SlotLinkComponent | null>(null);

export function SlotLinkProvider({
  link,
  children,
}: {
  link: SlotLinkComponent;
  children: ReactNode;
}) {
  return <SlotLinkContext.Provider value={link}>{children}</SlotLinkContext.Provider>;
}

export function SlotLink(props: SlotLinkProps) {
  const LinkComponent = useContext(SlotLinkContext) ?? 'a';
  return <LinkComponent {...props} />;
}
