import { describe, expect, it } from 'vitest';
import { createNotionDouble } from './notion-double';

describe('the Notion double', () => {
  it('reports the page count and the last sync (W-55)', async () => {
    const notion = createNotionDouble({
      pages: [
        { pageId: 'p1', title: 'A', lastSyncedAt: 'x' },
        { pageId: 'p2', title: 'B', lastSyncedAt: 'x' },
      ],
      lastSyncedAt: '2026-12-08T10:00:00.000Z',
    });
    await expect(notion.getWorkspaceSnapshot()).resolves.toEqual({
      pageCount: 2,
      lastSyncedAt: '2026-12-08T10:00:00.000Z',
    });
  });

  it('searches pages by title', async () => {
    const notion = createNotionDouble();
    const hits = await notion.searchPages('refund');
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ title: 'Help: refund policy' });
    await expect(notion.searchPages('nonexistent')).resolves.toHaveLength(0);
  });

  it('is read-only: two reads see the same workspace', async () => {
    const notion = createNotionDouble();
    const first = await notion.getWorkspaceSnapshot();
    await notion.searchPages('a');
    const second = await notion.getWorkspaceSnapshot();
    expect(second).toEqual(first);
  });

  it('arms the failure switches for checkers', async () => {
    const notion = createNotionDouble();
    notion.switches.failWith('refused');
    await expect(notion.searchPages('refund')).rejects.toMatchObject({
      fault: { kind: 'refused' },
    });
    notion.switches.revoke();
    await expect(notion.getWorkspaceSnapshot()).rejects.toMatchObject({
      fault: { kind: 'revoked' },
    });
    notion.switches.reset();
    await expect(notion.getWorkspaceSnapshot()).resolves.toBeTruthy();
  });
});
