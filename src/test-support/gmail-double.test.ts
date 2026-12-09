import { describe, expect, it } from 'vitest';
import { createGmailDouble, type SentEmail } from './gmail-double';

describe('the Gmail double', () => {
  it('serves a scripted inbox at the connected support address (W-52 scope)', async () => {
    const gmail = createGmailDouble();
    expect(gmail.supportAddress).toBe('support@birdseed.example');
    const messages = await gmail.fetchMessages();
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatchObject({
      subject: 'Dark mode, please',
      to: 'support@birdseed.example',
    });
  });

  it('sends a reply in-thread and records it in the outbox', async () => {
    const gmail = createGmailDouble();
    const result = await gmail.sendReply({
      threadId: 'thread-dark-mode',
      to: 'nell.abara@fieldnote.example',
      subject: 'Re: I was charged twice this month',
      text: 'Working on it now.',
    });
    expect(result).toMatchObject({ ok: true });
    expect(gmail.outbox satisfies readonly SentEmail[]).toHaveLength(1);
    expect(gmail.outbox[0]).toMatchObject({
      threadId: 'thread-dark-mode',
      to: 'nell.abara@fieldnote.example',
      subject: 'Re: I was charged twice this month',
      text: 'Working on it now.',
    });
  });

  it('refuses a reply with no recipient (W-39: the request must be complete)', async () => {
    const gmail = createGmailDouble();
    const result = await gmail.sendReply({
      threadId: 'thread-dark-mode',
      to: '',
      subject: 'Re: I was charged twice this month',
      text: 'Hello',
    });
    expect(result).toMatchObject({ ok: false });
    expect(gmail.outbox).toHaveLength(0);
  });

  it('returns a refusal for an unknown thread', async () => {
    const gmail = createGmailDouble();
    const result = await gmail.sendReply({
      threadId: 'thread-nope',
      to: 'nell.abara@fieldnote.example',
      subject: 'Re: I was charged twice this month',
      text: 'hello',
    });
    expect(result).toMatchObject({ ok: false });
    expect(gmail.outbox).toHaveLength(0);
  });

  it('models Gmail refusing a send (W-31: the draft comes back, nothing shows as sent)', async () => {
    const gmail = createGmailDouble();
    gmail.switches.failWith('refused', 'Gmail did not accept it. Try again.');
    await expect(
      gmail.sendReply({
        threadId: 'thread-dark-mode',
        to: 'nell.abara@fieldnote.example',
        subject: 'Re: I was charged twice this month',
        text: 'hello',
      }),
    ).rejects.toMatchObject({
      fault: { kind: 'refused', message: 'Gmail did not accept it. Try again.' },
    });
    expect(gmail.outbox).toHaveLength(0);
    gmail.switches.reset();
    await expect(
      gmail.sendReply({
        threadId: 'thread-dark-mode',
        to: 'nell.abara@fieldnote.example',
        subject: 'Re: I was charged twice this month',
        text: 'hello',
      }),
    ).resolves.toMatchObject({ ok: true });
  });

  it('models a revoked connection (W-59)', async () => {
    const gmail = createGmailDouble();
    gmail.switches.revoke();
    await expect(gmail.fetchMessages()).rejects.toMatchObject({ fault: { kind: 'revoked' } });
    gmail.switches.reset();
    await expect(gmail.fetchMessages()).resolves.toBeTruthy();
  });
});
