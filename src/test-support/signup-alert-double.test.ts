import { describe, expect, it } from 'vitest';
import { createSignupAlertDouble, type SentSignupAlert } from './signup-alert-double';

describe('the sign-up alert double', () => {
  const signup = {
    workspaceName: 'Bird Seed',
    actorEmail: 'viktor@birdseed.example',
    signedUpAt: '2026-12-08T09:05:00.000Z',
  };

  it('records the notification in the outbox', async () => {
    const sender = createSignupAlertDouble();
    await sender.notifyWorkspaceSignup(signup);
    expect(sender.outbox satisfies readonly SentSignupAlert[]).toHaveLength(1);
    expect(sender.outbox[0]).toMatchObject({
      signup,
      text: 'New workspace: Bird Seed signed up by viktor@birdseed.example',
    });
  });

  it('omits the actor when the signup has none', async () => {
    const sender = createSignupAlertDouble();
    await sender.notifyWorkspaceSignup({ ...signup, actorEmail: undefined });
    expect(sender.outbox[0]?.text).toBe('New workspace: Bird Seed signed up');
  });

  it('arms the fault gate like every other double', async () => {
    const sender = createSignupAlertDouble();
    sender.switches.failWith('down');
    await expect(sender.notifyWorkspaceSignup(signup)).rejects.toMatchObject({
      fault: { kind: 'down' },
    });
    expect(sender.outbox).toHaveLength(0);
  });
});
