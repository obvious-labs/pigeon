'use client';

/**
 * The "Erase this customer" act (issue #332): a typed-name confirmation
 * dialog at the foot of the customer details panel, owner-only. The
 * words come from the erasure core so the dialog and the server's gate
 * draw the same sentences; the confirm button stays disabled until the
 * typed name matches, and the server checks it again anyway.
 */
import { useState } from 'react';
import { useRouter } from 'next/navigation';

import { Button } from '@design/components/Button';
import { Dialog, DialogScrim } from '@design/components/Dialog';
import { Field } from '@design/components/Field';
import {
  ERASE_CUSTOMER_CONFIRM,
  ERASE_CUSTOMER_MISMATCH,
  customerNameMatches,
  eraseCustomerFieldLabel,
  eraseCustomerTitle,
  eraseCustomerWords,
} from '@/core/customers/erasure';
import { eraseCustomerAction } from './actions';

export function EraseCustomerDialog({
  customerId,
  customerName,
  conversationCount,
  onClose,
}: {
  customerId: string;
  customerName: string;
  conversationCount: number;
  onClose: () => void;
}) {
  const router = useRouter();
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [erasing, setErasing] = useState(false);
  const fieldId = 'erase-customer-confirm';
  const matches = customerNameMatches(typed, customerName);

  const erase = async () => {
    setErasing(true);
    try {
      const result = await eraseCustomerAction({ customerId, typedName: typed });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onClose();
      // The customer is gone; the refresh re-renders the route and the
      // redirect in the action lands the browser on the queue.
      router.refresh();
    } finally {
      setErasing(false);
    }
  };

  return (
    <>
      <DialogScrim />
      <Dialog
        title={eraseCustomerTitle(customerName)}
        alert
        // Escape closes an alert exactly as Cancel does (the Dec 9
        // decision): the library owns the gesture, the panel owns the
        // state it closes.
        onClose={onClose}
        describedBy={error ? `${fieldId}-error` : undefined}
        actions={
          <>
            <Button tone="quiet" onClick={onClose}>
              Cancel
            </Button>
            {/* The destructive act is the primary button (the dialog story's
                convention); the typed-name match gates it. */}
            <Button onClick={() => void erase()} disabled={!matches || erasing}>
              {ERASE_CUSTOMER_CONFIRM}
            </Button>
          </>
        }
      >
        <p>{eraseCustomerWords(customerName, conversationCount)}</p>
        <Field
          label={eraseCustomerFieldLabel(customerName)}
          id={fieldId}
          state={error ? 'error' : 'default'}
          error={error ?? undefined}
        >
          <input
            id={fieldId}
            className="pg-input"
            value={typed}
            autoComplete="off"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${fieldId}-error` : undefined}
            onChange={(event) => {
              setTyped(event.target.value);
              setError(null);
            }}
          />
        </Field>
        {/* The mismatch sentence sits ready under the field; the disabled
            button is the first gate, this is the explanation when the
            server refuses (a race, or a name changed since render). */}
        {error ? null : (
          <p id={`${fieldId}-note`} style={{ color: 'var(--text-secondary)', margin: 0 }}>
            {ERASE_CUSTOMER_MISMATCH}
          </p>
        )}
      </Dialog>
    </>
  );
}
