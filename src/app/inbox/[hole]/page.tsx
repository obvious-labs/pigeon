import { PlaceholderPage } from '@/ui/shell/PlaceholderPage';

/**
 * Every inbox pigeonhole and the All view share this route; the inbox
 * package fills it. /inbox/all is the view the sidebar's Inbox row opens.
 */
export default async function InboxHolePage({ params }: { params: Promise<{ hole: string }> }) {
  const { hole } = await params;
  const title = hole === 'all' ? 'Inbox' : `Inbox: ${hole}`;
  return <PlaceholderPage title={title} />;
}
