'use client';

import { useActionState } from 'react';

import { buttonClass } from '../../../../design/system/components/Button';
import { Field } from '../../../../design/system/components/Field';

export interface InviteFormState {
  /** The words under the field: a refusal, the seat quote, or the sent line. */
  message: string;
  /** error = an announcing refusal; success = the quote or the sent line. */
  tone: 'error' | 'success';
  /** Keep what the person typed on a refusal. */
  email: string;
}

export function InviteForm({
  action,
}: {
  action: (state: InviteFormState | undefined, formData: FormData) => Promise<InviteFormState>;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);

  return (
    <div className="team-invite-form">
      <form action={formAction}>
        <Field
          label="Email"
          id="invite-email"
          state={state?.tone === 'error' ? 'error' : 'default'}
          error={state?.tone === 'error' ? state.message : undefined}
        >
          <input
            id="invite-email-input"
            className="pg-input"
            type="email"
            autoComplete="email"
            name="email"
            placeholder="colleague@birdseed.example"
            defaultValue={state?.email ?? ''}
          />
        </Field>
        <button className={buttonClass()} type="submit" disabled={pending}>
          Send invite
        </button>
      </form>
      {state && state.tone === 'success' ? (
        <p className="team-invite-error" role="status">
          {state.message}
        </p>
      ) : null}
    </div>
  );
}
