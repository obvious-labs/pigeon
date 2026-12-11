'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';

import type { ActionResult } from '@/core/shared/action-result';
import { Button } from '@design/components/Button';
import { Card } from '@design/components/Card';
import {
  AMI_READING_MODES,
  amiReadingGuide,
  amiReadingLabel,
  type AmiReadingSetting,
} from '@/core/ami/settings';

/**
 * The What Ami reads card (issue #333): the workspace's redaction choice
 * as two pills and the guide line for the current one. Writes through the
 * domain layer like the autonomy pills, so the change lands in the
 * activity log and the gateway applies it on the very next model call.
 */
export function AmiReadingCard({
  reading,
  setReading,
}: {
  reading: AmiReadingSetting;
  setReading: (reading: string) => Promise<ActionResult<null>>;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const changeReading = (mode: string) => {
    startTransition(async () => {
      await setReading(mode);
      router.refresh();
    });
  };

  return (
    <Card>
      <h2>What Ami reads</h2>
      <fieldset aria-label="What Ami reads" className="ami-reading-pills">
        {AMI_READING_MODES.map((mode) => (
          <Button
            key={mode}
            size="sm"
            tone={mode === reading ? 'primary' : 'secondary'}
            pressed={mode === reading}
            onClick={() => changeReading(mode)}
            disabled={pending}
          >
            {amiReadingLabel(mode)}
          </Button>
        ))}
      </fieldset>
      <p className="ami-reading-guide">{amiReadingGuide(reading)}</p>
    </Card>
  );
}
