'use client';

import { useEffect, useState } from 'react';

/**
 * CK-9: a save gives visible confirmation. The saved hole's name draws a
 * Toast that clears itself after a few seconds — the dialog is gone by
 * then, so the state lives in the client leaf that owns the dialog, and
 * it survives the dialog unmounting.
 */
export function useSavedPigeonholeToast() {
  const [saved, setSaved] = useState<string | null>(null);

  useEffect(() => {
    if (saved === null) return;
    const timer = setTimeout(() => setSaved(null), 5000);
    return () => clearTimeout(timer);
  }, [saved]);

  return { saved, onSaved: setSaved };
}
