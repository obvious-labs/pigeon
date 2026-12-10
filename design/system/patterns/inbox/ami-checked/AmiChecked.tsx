import { Card } from '../../../components/Card';

import './ami-checked.css';

export interface AmiCheckedRow {
  /** The source the fact came from, e.g. "Stripe", "Notion" or "Pigeon docs". */
  source: string;
  /** What Ami checked, in one or two sentences. */
  text: string;
  /** Where the fact lives, when the source is linkable. */
  sourceUrl?: string;
}

export interface AmiCheckedProps {
  /** The card's label, e.g. "What Ami checked" — drawn uppercase and tracked. */
  title: string;
  /** The facts, at least one; a conversation with nothing checked draws no card at all. */
  rows: AmiCheckedRow[];
}

/**
 * The evidence card of what Ami checked before drafting (W-22).
 * Cut from design/prototypes/answer.html (#inbox-draft).
 */
export function AmiChecked({ title, rows }: AmiCheckedProps) {
  return (
    <Card surface="evidence">
      <span className="pg-checked-title">{title}</span>
      <div className="pg-checked">
        {rows.map((row, index) => (
          <div key={`${row.source}:${index}`}>
            <b>{row.source}</b>
            <span>
              {row.sourceUrl ? (
                <a href={row.sourceUrl} target="_blank" rel="noreferrer">
                  {row.text}
                </a>
              ) : (
                row.text
              )}
            </span>
          </div>
        ))}
      </div>
    </Card>
  );
}
