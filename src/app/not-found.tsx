import type { Metadata } from 'next';
import { NotFoundScreen } from './(site)/_components/NotFoundScreen';

export const metadata: Metadata = {
  title: 'Page not found | Pigeon',
};

/**
 * The 404 for every unknown path (P-9). Next resolves unknown top-level
 * routes against this root not-found, not the route group's, so it renders
 * the site's screen with its design and header.
 */
export default function NotFound() {
  return <NotFoundScreen />;
}
