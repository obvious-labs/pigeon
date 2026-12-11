'use client';

import { useActionState } from 'react';

import { buttonClass } from '@design/components/Button';
import { Field } from '@design/components/Field';
import { Select } from '@design/components/Select';

export interface InviteFormState {
  /** The words under the field: a refusal, the seat quote, or the sent line. */
  message: string;
  /** error = an announcing refusal; success = the quote or the sent line. */
  tone: 'error' | 'success';
  /** Keep what the person typed on a refusal. */
  email: string;
  /**
   * The refusal's bold lead, when the prototype bolds one ("Kwame Oyelaran
   * is already on the team." bold, the advice after it plain).
   */
  boldLead?: string;
}

/**
 * The invite card's form, the team prototype's states word for word (W-61).
 * `noValidate` keeps the browser's native bubble silent so an address that
 * is not an email reaches the server action and comes back with the
 * prototype's own sentence.
 */
export function InviteForm({
  action,
}: {
  action: (state: InviteFormState | undefined, formData: FormData) => Promise<InviteFormState>;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);

  return (
    <div className="team-invite-form">
      <form action={formAction} noValidate>
        <Field
          label="Email"
          id="invite-email-input"
          state={state?.tone === 'error' ? 'error' : 'default'}
        >
          <input
            id="invite-email-input"
            className="pg-input"
            type="email"
            autoComplete="email"
            name="email"
            placeholder="colleague@birdseed.example"
            defaultValue={state?.email ?? ''}
            aria-invalid={state?.tone === 'error' || undefined}
            aria-describedby={state?.tone === 'error' ? 'team-invite-problem' : undefined}
          />
        </Field>
        {state && state.tone === 'error' ? (
          <p id="team-invite-problem" className="team-invite-error" role="alert">
            {state.boldLead ? <b>{state.boldLead}</b> : null}
            {state.message}
          </p>
        ) : null}
        {/* The invited role (criterion A4, decision 0030): acceptance grants
            exactly what is chosen here — the server validates the value. */}
        <Field
          label="Role"
          id="invite-role-select"
          hint="Owners can manage the team, billing and connectors."
        >
          <Select id="invite-role-select" name="role" defaultValue="member">
            <option value="member">Member</option>
            <option value="owner">Owner</option>
          </Select>
        </Field>
        <button className={buttonClass()} type="submit" disabled={pending}>
          Send invite
        </button>
        {state && state.tone === 'success' ? (
          <p className="team-invite-error" role="status">
            {state.message}
          </p>
        ) : null}
      </form>
    </div>
  );
}
