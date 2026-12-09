'use client';

/**
 * Live catch-up, the client half (W-20): every few seconds this polls the
 * workspace's revision token through the find-and-revision API route and
 * refreshes the route when the token moves. The first poll only records
 * the baseline, so a change another person made while this tab was closed
 * does not force a pointless refresh on open. The server route resolves
 * the workspace, so nothing here needs to know which one it is.
 */
import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';

export function RevisionPoller() {
  const router = useRouter();
  const tokenRef = useRef<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    const poll = async () => {
      try {
        const res = await fetch('/api/inbox/revision');
        // A 401 (a session that expired while the tab sat open) and any
        // non-JSON answer are expected states, not errors — the poller
        // stays quiet and retries on the next tick (T5 anomaly b).
        const type = res.headers.get('content-type') ?? '';
        if (!res.ok || !type.includes('application/json')) {
          return;
        }
        const data = (await res.json()) as { token?: string };
        if (cancelled || typeof data.token !== 'string') {
          return;
        }
        if (tokenRef.current === null) {
          tokenRef.current = data.token;
          return;
        }
        if (data.token !== tokenRef.current) {
          tokenRef.current = data.token;
          router.refresh();
        }
      } catch {
        // A dropped poll is retried by the interval; logging each one
        // filled the console (T5 anomaly b), so it stays silent here.
      }
    };
    const interval = setInterval(poll, 5000);
    void poll();
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [router]);
  return null;
}
