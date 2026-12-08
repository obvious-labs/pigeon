'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/**
 * W-81: "It updates by itself." Re-fetches the server page every 30
 * seconds, so a teammate's note or a maker's new status shows up without
 * anyone reloading. Polling, not a socket: the page is a plain server
 * component and the cadence matches the app's other self-updating screens.
 */
const REFRESH_INTERVAL_MS = 30_000;

export function FeedbackRefresher() {
  const router = useRouter();

  useEffect(() => {
    const timer = setInterval(() => {
      router.refresh();
    }, REFRESH_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [router]);

  return null;
}
