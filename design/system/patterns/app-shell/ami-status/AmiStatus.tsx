import type { ReactNode } from 'react';
import { Button } from '../../../components/Button';
import './ami-status.css';

export type AmiStatusState = 'working' | 'paused';

export interface AmiStatusProps {
  state: AmiStatusState;
  /** The bold first line, e.g. "Ami is working". Defaults follow the state. */
  title?: string;
  /** The detail line under the title. */
  detail?: ReactNode;
  /** Paused only: renders the resume action under the detail line. */
  resumeLabel?: string;
  onResume?: () => void;
}

/**
 * The live Ami line at the foot of the sidebar.
 * Cut from design/prototypes/answer.html (#inbox and #inbox-ami-paused).
 */
export function AmiStatus({ state, title, detail, resumeLabel, onResume }: AmiStatusProps) {
  const defaultTitle = state === 'working' ? 'Ami is working' : 'Ami is paused';
  return (
    <div className="pg-ami-status">
      <b>
        <span className={`pg-dot${state === 'paused' ? ' pg-dot--paused' : ''}`} aria-hidden="true" />
        {title ?? defaultTitle}
      </b>
      {detail}
      {state === 'paused' && resumeLabel ? (
        <Button size="sm" tone="secondary" onClick={onResume}>
          {resumeLabel}
        </Button>
      ) : null}
    </div>
  );
}
