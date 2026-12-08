import { Dialog, DialogScrim } from '../../components/Dialog';
import { Button } from '../../components/Button';

export default {
  title: 'Components/Dialog',
  tags: ['autodocs'],
  component: Dialog,
};

export const Confirm = {
  name: 'Confirm cancel, with the destructive action',
  render: () => (
    <>
      <DialogScrim />
      <Dialog
        alert
        title="Cancel Flock?"
        describedBy="bl-cancel-line"
        actions={
          <>
            <Button>Cancel Flock</Button>
            <Button tone="quiet">Keep Flock</Button>
          </>
        }
      >
        <p
          id="bl-cancel-line"
          style={{ color: 'var(--text-secondary)', margin: 0 }}
        >
          Flock stays on until December 18, the end of the month you've paid for. Then Bird
          Seed moves to Fledgling: 100 conversations a month and 2 seats. Nothing is deleted,
          and you can keep Flock any time before then.
        </p>
      </Dialog>
    </>
  ),
};

export const PhoneFind = {
  name: 'Find on the phone',
  parameters: { viewport: { defaultViewport: 'ds390' } },
  render: () => (
    <>
      <DialogScrim />
      <Dialog title="Find" titleHidden>
        <input className="pg-input" aria-label="Find" type="search" />
      </Dialog>
    </>
  ),
};
