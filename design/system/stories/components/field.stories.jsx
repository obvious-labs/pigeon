import { Field } from '../../components/Field';

export default {
  title: 'Components/Field',
  tags: ['autodocs'],
  component: Field,
  argTypes: {
    state: { control: 'inline-radio', options: ['default', 'error'] },
    size: { control: 'inline-radio', options: ['md', 'sm'] },
  },
};

export const Default = {
  name: 'Labelled text field',
  render: () => (
    <Field label="Allowed sites" id="cn-allowed-sites">
      <textarea id="cn-allowed-sites" className="pg-input" rows={3} placeholder="birdseed.example" />
    </Field>
  ),
};

export const Error = {
  name: 'Field with an error',
  render: () => (
    <Field
      label="New rule"
      id="ami-rule-new"
      state="error"
      size="sm"
      error="That rule is too long. Keep it to one sentence of up to 200 characters."
      hint={
        <>
          One sentence, up to 200 characters.{' '}
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12px' }}>250 of 200</span>
        </>
      }
    >
      <input
        id="ami-rule-new"
        className="pg-input"
        placeholder="Never offer a discount."
        value="When a customer asks for a refund on a charge older than ninety days, explain kindly that the refund window has closed, point them to the billing page, offer to help them change plans instead, and then hand the conversation to Wren so she can decide."
        aria-invalid="true"
        aria-describedby="ami-rule-new-hint ami-rule-new-error"
      />
    </Field>
  ),
};
