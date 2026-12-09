import type { ReactNode } from 'react';
import './ami-draft.css';

export interface AmiDraftProps {
  /** The card's heading, e.g. "Ami's draft" or a person's reply (W-39). */
  title?: string;
  /** The draft's setting line in the header, e.g. "Billing is set to Ask first". */
  status: string;
  body: string;
  /** The extra approval the draft needs, drawn as a checkbox line, e.g. "Also refund $58.00 in Stripe when this sends". */
  approve?: string;
  approveChecked?: boolean;
  /** The actions under the draft; Approve and send is the one filled button, from the Button component. */
  actions?: ReactNode;
}

/**
 * A reply Ami drafted, waiting for approval.
 * Cut from design/prototypes/answer.html (#inbox-draft).
 */
export function AmiDraft({ title, status, body, approve, approveChecked, actions }: AmiDraftProps) {
  return (
    <div className="pg-draft">
      <div className="pg-draft-hd">
        <b>{title ?? "Ami's draft"}</b>
        <span className="pg-msg-time">{status}</span>
      </div>
      <p className="pg-draft-body">{body}</p>
      {approve ? (
        <label className="pg-draft-act">
          <input type="checkbox" defaultChecked={approveChecked} />
          {approve}
        </label>
      ) : null}
      {actions ? <div className="pg-draft-actions">{actions}</div> : null}
    </div>
  );
}
