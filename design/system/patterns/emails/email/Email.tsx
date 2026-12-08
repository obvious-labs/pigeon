import type { ReactNode } from 'react';
import '../../../components/brand.css';
import './email.css';

export interface EmailProps {
  /** The email subject as the card's heading. */
  title: string;
  /** A status chip above the title, e.g. "Paid", from the Chip component. */
  chip?: ReactNode;
  /** The card's body: paragraphs, the receipt facts, the actions. */
  children: ReactNode;
  /** The small print under the card, e.g. why the person gets this email. */
  foot: string;
}

/**
 * The envelope and card every Pigeon email is drawn in.
 * Cut from design/prototypes/emails.html (#email-sign-in, #email-receipt).
 */
export function Email({ title, chip, children, foot }: EmailProps) {
  return (
    <div className="em-mail">
      <p className="pg-wordmark">pigeon</p>
      <div className="em-card">
        {chip}
        <h1 className="em-title">{title}</h1>
        {children}
      </div>
      <p className="em-foot">{foot}</p>
    </div>
  );
}

/** One row of a receipt's facts: the field and its value. */
export interface EmailFactProps {
  term: string;
  detail: string;
}

export function EmailFact({ term, detail }: EmailFactProps) {
  return (
    <div>
      <dt>{term}</dt>
      <dd>{detail}</dd>
    </div>
  );
}
