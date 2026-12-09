import { Button } from '@design/components/Button';
import { StepEyebrow } from './setup-wizard';

const CONNECTORS: {
  name: string;
  description: string;
  state: 'connectable' | 'coming-soon' | 'gmail';
}[] = [
  { name: 'Stripe', description: 'Charges and plans, for billing answers.', state: 'connectable' },
  { name: 'Notion', description: 'Your help pages and internal notes.', state: 'connectable' },
  { name: 'Sentry', description: 'Errors, matched to bug reports.', state: 'coming-soon' },
  { name: 'Linear', description: 'Turn a flock into an issue.', state: 'coming-soon' },
  { name: 'GitHub', description: 'Know the moment a fix ships.', state: 'connectable' },
];

interface StepConnectorsProps {
  connected: boolean;
  pending: boolean;
  onBack: () => void;
  onSkip: () => void;
}

export function StepConnectors(props: StepConnectorsProps) {
  const connectedCount = props.connected ? 1 : 0;
  return (
    <>
      <StepEyebrow n={3} />
      <h1 className="pg-t-page ob-step-heading" tabIndex={-1}>
        Give Ami something to go on.
      </h1>
      <p className="pg-t-lead ob-onboard-lead">
        The more Ami can check, the fewer questions come back to you. Skip any of these and add them
        later.
      </p>
      <div className="ob-connectors">
        {CONNECTORS.map((connector) => (
          <div className="ob-connector-row" key={connector.name}>
            <div className="ob-connector-copy">
              <b>{connector.name}</b>
              <span className="pg-t-meta">{connector.description}</span>
            </div>
            {connector.state === 'coming-soon' ? (
              <span className="pg-t-meta">Coming soon</span>
            ) : (
              <Button tone="secondary" disabled aria-label={`${connector.name} opens after setup`}>
                Connect
              </Button>
            )}
          </div>
        ))}
      </div>
      <p className="pg-t-meta ob-address-note">
        {connectedCount} of 3 connected. Slack and the chat widget live under Connectors too.
      </p>
      <div className="ob-step-actions">
        <Button tone="secondary" size="lg" disabled={props.pending} onClick={props.onBack}>
          Back
        </Button>
        <Button tone="secondary" size="lg" disabled={props.pending} onClick={props.onSkip}>
          Skip for now
        </Button>
      </div>
    </>
  );
}
