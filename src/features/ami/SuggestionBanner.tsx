'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

import { Button } from '@design/components/Button';
import type { PigeonholeSettingsScreenProps } from './PigeonholeSettingsScreen';

/**
 * Ami's suggestion banner (W-47): the client leaf that proposes a hole
 * Ami noticed the workspace needs. "No thanks" hides the banner for this
 * visit; a reload brings it back until the hole exists, which is the only
 * durable dismissal (W-47).
 */
export function SuggestionBanner({
  suggestion,
  addSuggestedPigeonhole,
}: {
  suggestion: NonNullable<PigeonholeSettingsScreenProps['suggestion']>;
  addSuggestedPigeonhole: PigeonholeSettingsScreenProps['addSuggestedPigeonhole'];
}) {
  const router = useRouter();
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) return null;

  return (
    <div className="pg-banner" aria-live="polite">
      <div>
        <b>{suggestion.headline}</b>
        <span className="pg-banner-line">{suggestion.line}</span>
      </div>
      <div className="pigeonhole-settings-banner-actions">
        <Button
          tone="secondary"
          onClick={() => {
            void addSuggestedPigeonhole().then((result) => {
              if (result.ok) router.refresh();
            });
          }}
        >
          Add it
        </Button>
        <Button tone="secondary" onClick={() => setDismissed(true)}>
          No thanks
        </Button>
      </div>
    </div>
  );
}
