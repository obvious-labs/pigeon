import { Dialog, DialogScrim } from '../../components/Dialog';
import { Button } from '../../components/Button';
import { Field } from '../../components/Field';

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
            {/* Build-owner directive (Dec 10 2026): primary rightmost, cancel
                and secondary to its left — DOM order, which is tab order. */}
            <Button tone="quiet">Keep Flock</Button>
            <Button>Cancel Flock</Button>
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

const FORM_GROUP_GAP = { gap: 'var(--form-gap-group)' }; // 24px, group to group

export const FormDialog = {
  name: 'Form dialog, full-width fields and the action-row rule',
  render: () => (
    <>
      <DialogScrim />
      <Dialog
        title="New pigeonhole"
        actions={
          <>
            <Button tone="quiet">Cancel</Button>
            <Button>Add pigeonhole</Button>
          </>
        }
      >
        {/* The build-owner directive (Dec 10 2026): fields span the dialog's
            full content width; stacked groups sit 24px apart
            (--form-gap-group), label 8px above its control and helper text
            6px under it. A field that needs the card width opts out with
            the Field narrow prop. */}
        <div style={{ ...FORM_GROUP_GAP, display: 'flex', flexDirection: 'column' }}>
          <Field
            label="Name"
            id="ds-form-name"
            hint="A word or two your team already says, like Billing."
          >
            <input
              id="ds-form-name"
              className="pg-input"
              placeholder="Billing"
              aria-describedby="ds-form-name-hint"
            />
          </Field>
          <Field label="Goes to" id="ds-form-goes-to">
            <select id="ds-form-goes-to" className="pg-select">
              <option>Wren Hood</option>
              <option>Ami</option>
              <option>Everyone</option>
              <option>Nobody</option>
            </select>
          </Field>
        </div>
      </Dialog>
    </>
  ),
};
