'use client';

import { useState } from 'react';

import { Switch } from '../../../design/system/components/Switch';
import { RETURN_FLIGHT_SWITCH_OFF, RETURN_FLIGHT_SWITCH_ON } from '../../core/flocks/copy';

/**
 * The Return flight card's switch (K-7): arming or disarming is logged,
 * so the card's change log shows who changed it and when. The page
 * re-renders with the card's new words after the change.
 */
export function ReturnFlightSwitch({
  flockId,
  armed,
  setFlight,
}: {
  flockId: string;
  armed: boolean;
  setFlight: (flockId: string, armed: boolean) => Promise<{ ok: boolean }>;
}) {
  const [busy, setBusy] = useState(false);

  async function toggle(next: boolean) {
    setBusy(true);
    await setFlight(flockId, next);
    setBusy(false);
  }

  return (
    <Switch
      checked={armed}
      onToggle={busy ? undefined : toggle}
      aria-label={armed ? RETURN_FLIGHT_SWITCH_OFF : RETURN_FLIGHT_SWITCH_ON}
    />
  );
}
