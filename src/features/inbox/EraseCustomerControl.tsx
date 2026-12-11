'use client';

/**
 * The "Erase this customer" control (issue #332): the quiet button at the
 * foot of the customer details panel and the typed-name dialog it opens.
 * Owner-only: the page renders the control only for an owner, and the
 * server action checks the role again.
 */
import { useState } from 'react';

import { Button } from '@design/components/Button';

import { EraseCustomerDialog } from './EraseCustomerDialog';

export function EraseCustomerControl({
  customerId,
  customerName,
  conversationCount,
}: {
  customerId: string;
  customerName: string;
  conversationCount: number;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button tone="quiet" size="sm" onClick={() => setOpen(true)}>
        Erase this customer
      </Button>
      {open ? (
        <EraseCustomerDialog
          customerId={customerId}
          customerName={customerName}
          conversationCount={conversationCount}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}
