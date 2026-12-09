import { describe, expect, it } from 'vitest';
import { createChatWidgetDouble } from './chatwidget-double';

describe('the chat widget double', () => {
  it('allows an allow-listed site with a key (C-10)', async () => {
    const widget = createChatWidgetDouble();
    await expect(widget.checkSite('app.birdseed.example', 'key_123')).resolves.toEqual({
      allowed: true,
      siteId: 'app.birdseed.example',
    });
  });

  it('refuses a site that is not on the list with the not-allowed copy (C-10)', async () => {
    const widget = createChatWidgetDouble();
    const result = await widget.checkSite('evil.example', 'key_123');
    expect(result).toEqual({ allowed: false, reason: 'Chat is not available on this site' });
  });

  it('refuses when there is no key', async () => {
    const widget = createChatWidgetDouble();
    await expect(widget.checkSite('app.birdseed.example', undefined)).resolves.toEqual({
      allowed: false,
      reason: 'This chat is not set up',
    });
    await expect(widget.checkSite('app.birdseed.example', '')).resolves.toMatchObject({
      allowed: false,
    });
  });

  it('can be allow-listed at runtime', async () => {
    const widget = createChatWidgetDouble();
    widget.allowSite('shop.birdseed.example');
    await expect(widget.checkSite('shop.birdseed.example', 'key_123')).resolves.toMatchObject({
      allowed: true,
    });
    widget.disallowSite('shop.birdseed.example');
    await expect(widget.checkSite('shop.birdseed.example', 'key_123')).resolves.toMatchObject({
      allowed: false,
    });
  });

  it('arms the failure switches for checkers', async () => {
    const widget = createChatWidgetDouble();
    widget.switches.failWith('refused');
    await expect(widget.checkSite('app.birdseed.example', 'key_123')).rejects.toMatchObject({
      fault: { kind: 'refused' },
    });
    widget.switches.revoke();
    await expect(widget.checkSite('app.birdseed.example', 'key_123')).rejects.toMatchObject({
      fault: { kind: 'revoked' },
    });
    widget.switches.reset();
    await expect(widget.checkSite('app.birdseed.example', 'key_123')).resolves.toMatchObject({
      allowed: true,
    });
  });
});
