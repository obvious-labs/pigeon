import { Card } from '../../../components/Card';
import { Skeleton } from '../../../components/Skeleton';
import { Spinner } from '../../../components/Spinner';
import './ami-waiting.css';

export interface AmiWaitingProps {
  /** The status words, announced through the spinner; the sidebar's own
   * working line says "Ami is working". */
  label?: string;
}

/**
 * What shows while Ami is on a long errand and nothing of its answer has
 * arrived yet: the turning ring, the status words, and placeholder blocks
 * shaped like the evidence and draft that will take their places.
 * The prototypes draw no loading state; this is authored from the tokens
 * per the design-system change order (rev 10).
 */
export function AmiWaiting({ label = 'Ami is working' }: AmiWaitingProps) {
  return (
    <div className="pg-ami-wait">
      <Card surface="evidence">
        <Spinner label={label} size={16} />
        <span className="pg-ami-wait-lines">
          <Skeleton width="40%" height={12} />
          <Skeleton height={12} />
          <Skeleton width="85%" height={12} />
        </span>
      </Card>
    </div>
  );
}
