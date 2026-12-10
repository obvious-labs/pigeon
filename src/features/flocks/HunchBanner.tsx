'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

import { Button } from '@design/components/Button';
import { Notice } from '@design/components/Notice';
import {
  HUNCH_DISMISS_LABEL,
  HUNCH_MAKE_LABEL,
  flockMadeNotice,
  hunchBannerHeadline,
  hunchDismissedNotice,
  HUNCH_DISMISSED_FOREVER,
} from '../../core/flocks/copy';
import type { ActionResult } from '@/core/shared/action-result';
import './flocks.css';

export interface HunchBannerProps {
  hunchId: string;
  sampleSize: number;
  /** The banner's second line: what the messages look like. */
  line: string;
  /** The app edge's two actions, passed down so features import no app code. */
  makeFlock: (hunchId: string) => Promise<ActionResult<{ title: string; people: number }>>;
  dismissHunch: (hunchId: string) => Promise<ActionResult<{ sampleSize: number }>>;
}

/**
 * Ami's hunch banner (K-2, K-3): the one component the Flocks list and the
 * inbox screen both mount. "Make it a flock" turns the sample messages into
 * a flock in the air; "Not related" dismisses the hunch and Ami never
 * raises that hunch again (the dismissed tombstone sees to it).
 */
export function HunchBanner({
  hunchId,
  sampleSize,
  line,
  makeFlock,
  dismissHunch,
}: HunchBannerProps) {
  const router = useRouter();
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (notice !== null) {
    return <Notice role="status">{notice}</Notice>;
  }

  const make = async () => {
    setBusy(true);
    try {
      const result = await makeFlock(hunchId);
      if (result.ok) {
        setNotice(flockMadeNotice(result.data.title, result.data.people));
        router.refresh();
        return;
      }
      // A refusal is not a dismissal: the failure line the edge sends is
      // the honest reason (the starter-tap refusal, the already-made
      // line), so the notice draws those words, never the dismissed copy.
      setNotice(result.error);
    } finally {
      setBusy(false);
    }
  };

  const dismiss = async () => {
    setBusy(true);
    try {
      const result = await dismissHunch(hunchId);
      setNotice(
        [
          hunchDismissedNotice(result.ok ? result.data.sampleSize : sampleSize),
          HUNCH_DISMISSED_FOREVER,
        ].join(' '),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <fieldset className="fl-hunch" aria-busy={busy}>
      <div className="pg-banner" aria-live="polite">
        <div>
          <b>{hunchBannerHeadline(sampleSize)}</b>
          <span className="pg-banner-line">{line}</span>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
          <Button onClick={make} disabled={busy}>
            {HUNCH_MAKE_LABEL}
          </Button>
          <Button tone="secondary" onClick={dismiss} disabled={busy}>
            {HUNCH_DISMISS_LABEL}
          </Button>
        </div>
      </div>
    </fieldset>
  );
}
