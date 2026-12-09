import { ErrorState } from '../../components/ErrorState';
import { Notice } from '../../components/Notice';
import { Button } from '../../components/Button';
import { Toast } from '../../components/Toast';
import { PageBanner } from '../../patterns/inbox/page-banner/PageBanner';
import '../../../tokens.css';
import '../../../fonts.css';

const meta = {
  title: 'Foundations/Errors',
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component: [
          'Every failure surface the library builds, together. Compose error UIs from these instead of drawing a new one.',
          '',
          '**The wording pattern.** Every failure says what happened, whether anything was lost, and the one thing to do. The library ships the slots; the copy is the caller\'s.',
          '',
          '**Which surface.** ErrorState for a boundary or a page that did not come up; the failure Page banner for a failure at the top of a page that still works; the failure Notice beside the control that failed; Button busy while an action runs; the failure Toast to confirm a send that did not go through; GlobalErrorState for the root boundary, drawn without the app (see Components/ErrorState).',
        ].join('\n'),
      },
    },
  },
} satisfies Record<string, unknown>;

export default meta;

export const Page = {
  name: 'Every failure surface',
  render: () => (
    <div style={{ display: 'grid', gap: 16 }}>
      <PageBanner
        tone="failure"
        title="Gmail disconnected"
        line="New mail waits in Gmail. Nothing is lost; reconnect by December 12, 9:00 AM to keep sorting."
        action={<Button>Reconnect</Button>}
      />
      <Notice tone="failure">
        We couldn't reach Gmail just now. No message was lost; reconnect and sorting picks up
        where it stopped.
      </Notice>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <Button busy>Send reply</Button>
        <span>Sending a reply while Ami is down: the label stays, the button runs.</span>
      </div>
      <ErrorState
        title="Something went wrong on our side"
        actions={<Button>Refresh</Button>}
      >
        Refresh to try again. Nothing you did was lost.
      </ErrorState>
      <Toast
        tone="failure"
        line="Pigeon will try again in a moment. Nothing was lost."
        action={
          <Button size="sm" tone="quiet">
            Retry
          </Button>
        }
      >
        Reply didn't send
      </Toast>
    </div>
  ),
};
