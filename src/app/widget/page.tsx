import type { Metadata } from 'next';
import { headers } from 'next/headers';

import { authorizeVisitorSite } from '@/core/conversations/visitor';
import { getOrganization } from '@/core/workspace';
import { getDb } from '@/db';
import { WidgetChat } from './WidgetChat';
import { originOf } from './origin';
import './widget-page.css';

export const metadata: Metadata = {
  title: 'Chat',
  // The widget is an iframe target; keep robots away from it.
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

/**
 * The widget page the embed snippet loads into an iframe (C-6). The host
 * page's Referer rides on an iframe document request, so this server
 * component holds the authoritative C-10 check: the connector key from the
 * query and the origin from the header decide between the chat and the
 * refusal screens ("This chat is not set up", or "Chat is not available on
 * this site"). Nothing here reads the signed-in app.
 */
export default async function WidgetPage({
  searchParams,
}: {
  searchParams: Promise<{ key?: string }>;
}) {
  const { key } = await searchParams;
  // Next.js sets Referer from the iframe's embedding document request.
  const origin = originOf((await headers()).get('referer'));
  const authorization = await authorizeVisitorSite(getDb(), {
    widgetKey: key,
    origin,
  });

  if (!authorization.ok) {
    return (
      <WidgetChat
        authorization={{ allowed: false, reason: authorization.reason }}
        widgetKey={key ?? ''}
      />
    );
  }
  // The tagline names the workspace the widget key belongs to — not the
  // demo workspace (checker finding B): read the connector organization's
  // display name server-side, where the key was already resolved.
  const organizationRow = await getOrganization(getDb(), authorization.organizationId);
  return (
    <WidgetChat
      authorization={{ allowed: true }}
      widgetKey={key ?? ''}
      organizationName={organizationRow?.name}
    />
  );
}
