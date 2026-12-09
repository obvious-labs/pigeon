'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';

import { Button } from '@design/components/Button';
import { Card } from '@design/components/Card';

/**
 * The autonomy card (OD10-09): the interactive leaf of the Ami screen's
 * side column. A hole's level writes through the domain layer and the
 * refresh records the change in the activity log (W-42).
 */
export function AmiAutonomyCard({
  autonomy,
  setAutonomy,
}: {
  autonomy: { id: string; name: string; level: string }[];
  setAutonomy: (pigeonholeId: string, level: string) => Promise<void>;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const AUTONOMY_PILLS = ['Draft', 'Ask first', 'Send'] as const;
  const LEVEL_FOR_PILL = ['draft_only', 'ask_first', 'send'] as const;

  const changeAutonomy = (pigeonholeId: string, level: string) => {
    startTransition(async () => {
      await setAutonomy(pigeonholeId, level);
      router.refresh();
    });
  };

  return (
    <Card surface="strong">
      <h2>Autonomy, by pigeonhole</h2>
      {autonomy.map((hole) => {
        const active = LEVEL_FOR_PILL.indexOf(
          (hole.level as (typeof LEVEL_FOR_PILL)[number]) ?? 'draft_only',
        );
        return (
          <div key={hole.id} className="ami-autonomy-row">
            <span className="ami-autonomy-name">{hole.name}</span>
            <fieldset
              aria-label={`Autonomy for ${hole.name}`}
              className="ami-autonomy-pills"
            >
              {AUTONOMY_PILLS.map((pill, index) => (
                <Button
                  key={pill}
                  size="sm"
                  tone={index === active ? 'primary' : 'secondary'}
                  pressed={index === active}
                  onClick={() =>
                    changeAutonomy(hole.id, LEVEL_FOR_PILL[index] ?? 'draft_only')
                  }
                  disabled={pending}
                >
                  {pill}
                </Button>
              ))}
            </fieldset>
          </div>
        );
      })}
    </Card>
  );
}
