'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';

import type { ActionResult } from '@/core/shared/action-result';
import { Button } from '@design/components/Button';
import { Card } from '@design/components/Card';
import { Chip } from '@design/components/Chip';
import { reservedAutonomyFor } from '@/core/ami/autonomy';
import { autonomyLabel } from '@/core/ami/settings';

/**
 * The autonomy card (OD10-09): the interactive leaf of the Ami screen's
 * side column. A hole's level writes through the domain layer and the
 * refresh records the change in the activity log (W-42).
 */
export function AmiAutonomyCard({
  autonomy,
  setAutonomy,
}: {
  autonomy: { id: string; name: string; nameKey: string; level: string }[];
  setAutonomy: (pigeonholeId: string, level: string) => Promise<ActionResult<null>>;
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
        // A-11: a reserved hole's behavior is the product's chip word (Never
        // Ami, No reply), not a level — it draws its chip and no pills, so
        // nothing here can aim a level the server (ReservedAutonomyError)
        // refuses. The slug decides reservedness, not the stored level: a
        // pre-guard workspace's Draft only on a reserved hole must not
        // bring the pills back (the Dec 10 production finding on #247).
        const reserved = reservedAutonomyFor(hole.nameKey);
        if (reserved) {
          return (
            <div key={hole.id} className="ami-autonomy-row">
              <span className="ami-autonomy-name">{hole.name}</span>
              <Chip tone="solid">{autonomyLabel(reserved)}</Chip>
            </div>
          );
        }
        const active = LEVEL_FOR_PILL.indexOf(hole.level as (typeof LEVEL_FOR_PILL)[number]);
        return (
          <div key={hole.id} className="ami-autonomy-row">
            <span className="ami-autonomy-name">{hole.name}</span>
            <fieldset aria-label={`Autonomy for ${hole.name}`} className="ami-autonomy-pills">
              {AUTONOMY_PILLS.map((pill, index) => (
                <Button
                  key={pill}
                  size="sm"
                  tone={index === active ? 'primary' : 'secondary'}
                  pressed={index === active}
                  onClick={() => changeAutonomy(hole.id, LEVEL_FOR_PILL[index] ?? 'draft_only')}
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
