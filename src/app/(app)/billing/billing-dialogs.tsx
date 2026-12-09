'use client';

import { useState, useTransition } from 'react';

import { Button } from '../../../../design/system/components/Button';
import { Dialog, DialogScrim } from '../../../../design/system/components/Dialog';
import { Chip } from '../../../../design/system/components/Chip';
import type { BillingAction, BillingInvoiceView } from '@/core/billing/billing-view';
import './billing.css';

/**
 * The Billing page's dialogs and action buttons (T9): the Cancel Flock
 * confirmation, the receipt dialog behind every invoice's Receipt link, and
 * the mapping of a state's actions onto the page's server actions. Actions
 * arrive as props so this client module imports no app code; a refused
 * transition simply re-derives the true state on refresh.
 */

/** The variant each action kind maps onto the checkout action with. */
const CHECKOUT_VARIANT: Record<string, 'trial' | 'change' | 'restart' | null> = {
  add_card: 'trial',
  change_card: 'change',
  update_card: 'restart',
  restart: 'restart',
};

export interface BillingActionsProps {
  actions: BillingAction[];
  startTrial: () => Promise<void>;
  startCheckout: (variant: 'trial' | 'change' | 'restart') => Promise<void>;
  cancelFlock: () => Promise<void>;
  resumeFlock: () => Promise<void>;
  /** The workspace's own name (W-75): the cancel dialog never hardcodes one. */
  workspaceName?: string;
  /** The day already paid for, shown in the cancel dialog when a paid period exists. */
  runsUntil?: string | null;
}

/**
 * The buttons a billing banner or plan card carries, mapped onto the page's
 * server actions. Cancel Flock opens its own confirmation dialog first
 * (the prototype draws the cancellation as a settled state, never a jump).
 */
export function BillingActions({
  actions,
  startTrial,
  startCheckout,
  cancelFlock,
  resumeFlock,
  workspaceName,
  runsUntil,
}: BillingActionsProps) {
  return (
    <div className="bl-actions">
      {actions.map((action) => {
        if (action.kind === 'start_trial') {
          return (
            <Button key={action.kind} tone={action.tone} onClick={() => void startTrial()}>
              {action.words}
            </Button>
          );
        }
        if (action.kind === 'resume') {
          return (
            <Button key={action.kind} tone={action.tone} onClick={() => void resumeFlock()}>
              {action.words}
            </Button>
          );
        }
        if (action.kind === 'cancel') {
          return (
            <CancelFlockDialog
              key={action.kind}
              cancelFlock={cancelFlock}
              workspaceName={workspaceName}
              runsUntil={runsUntil}
            />
          );
        }
        const variant = CHECKOUT_VARIANT[action.kind];
        if (!variant) return null;
        return (
          <Button key={action.kind} tone={action.tone} onClick={() => void startCheckout(variant)}>
            {action.words}
          </Button>
        );
      })}
    </div>
  );
}

function CancelFlockDialog({
  cancelFlock,
  workspaceName,
  runsUntil,
}: {
  cancelFlock: () => Promise<void>;
  workspaceName?: string;
  runsUntil?: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  if (!open) {
    return (
      <Button tone="quiet" onClick={() => setOpen(true)}>
        Cancel Flock
      </Button>
    );
  }

  return (
    <>
      <DialogScrim />
      <Dialog
        title="Cancel Flock"
        alert
        actions={
          <>
            <Button tone="quiet" onClick={() => setOpen(false)}>
              Keep Flock
            </Button>
            <Button
              tone="secondary"
              disabled={pending}
              onClick={() =>
                startTransition(() => {
                  void cancelFlock();
                })
              }
            >
              Cancel Flock
            </Button>
          </>
        }
      >
        <p className="bl-dialog-line">
          Flock runs until {runsUntil ?? 'the day already paid for'}. After that,{' '}
          {workspaceName ?? 'your workspace'} moves to Fledgling: 100 conversations a month and 2
          seats. Nothing is deleted.
        </p>
      </Dialog>
    </>
  );
}

export function ReceiptDialog({ invoice }: { invoice: BillingInvoiceView }) {
  const [open, setOpen] = useState(false);

  const download = () => {
    // The receipt is the dialog's own facts, as the prototype draws them —
    // generated here, since Stripe's hosted receipt is not stored.
    const lines = [
      invoice.receipt.title,
      '',
      invoice.receipt.line,
      '',
      ...invoice.receipt.facts.map((fact) => `${fact.term}: ${fact.description}`),
    ].join('\n');
    const blob = new Blob([lines], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${invoice.receipt.title.toLowerCase().replaceAll(' ', '-')}.txt`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  if (!open) {
    return (
      <button type="button" className="pg-link" onClick={() => setOpen(true)}>
        Receipt
      </button>
    );
  }

  return (
    <>
      <DialogScrim />
      <Dialog
        title={invoice.receipt.title}
        actions={
          <>
            <Button tone="quiet" onClick={() => setOpen(false)}>
              Close
            </Button>
            <Button tone="secondary" onClick={download}>
              Download receipt
            </Button>
          </>
        }
      >
        <p className="bl-dialog-line">{invoice.receipt.line}</p>
        <dl className="bl-facts">
          {invoice.receipt.facts.map((fact) => (
            <div key={fact.term}>
              <dt>{fact.term}</dt>
              <dd>{fact.description}</dd>
            </div>
          ))}
        </dl>
        <p className="bl-notice">
          <Chip tone={invoice.receipt.statusChip.tone}>{invoice.receipt.statusChip.words}</Chip>
        </p>
      </Dialog>
    </>
  );
}
