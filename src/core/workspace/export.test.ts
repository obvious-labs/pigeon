/**
 * The export core's pure paths (issue #332): the size decision, the signed
 * link token's roundtrip and refusals, and the email's words. The db read
 * itself is pinned in the export db test.
 */
import { describe, expect, it } from 'vitest';

import {
  decideExportDelivery,
  EXPORT_INLINE_LIMIT_BYTES,
  EXPORT_LINK_TTL_HOURS,
  serializeExport,
  signExportToken,
  verifyExportToken,
} from './export';
import { ExportEmail } from '@/emails/pigeon';
import { renderEmail } from '@/emails/render';
import type { WorkspaceExport } from './export';

describe('export delivery', () => {
  it('hands a small export back inline and emails a large one', () => {
    expect(decideExportDelivery(0)).toBe('inline');
    expect(decideExportDelivery(EXPORT_INLINE_LIMIT_BYTES)).toBe('inline');
    expect(decideExportDelivery(EXPORT_INLINE_LIMIT_BYTES + 1)).toBe('email');
  });

  it('serializes the export as one JSON document', () => {
    const data: WorkspaceExport = {
      exportedAt: '2026-12-11T00:00:00.000Z',
      workspace: {
        name: 'Bird Seed',
        slug: 'bird-seed',
        supportAddress: null,
        amiReading: 'redact',
        pigeonholes: [],
        houseRules: [],
        createdAt: '2026-12-01T00:00:00.000Z',
      },
      people: [],
      conversations: [],
    };
    const json = serializeExport(data);
    expect(JSON.parse(json)).toEqual(data);
  });
});

describe('export link token', () => {
  const now = new Date('2026-12-11T00:00:00.000Z');

  it('roundtrips: the verifier names the workspace and requester', () => {
    const token = signExportToken({
      organizationId: 'org_1',
      userId: 'user_1',
      expiresAt: new Date(now.getTime() + EXPORT_LINK_TTL_HOURS * 60 * 60 * 1000),
    });
    const verdict = verifyExportToken(token, now);
    expect(verdict).toEqual({ ok: true, organizationId: 'org_1', userId: 'user_1' });
  });

  it('refuses a token past its expiry', () => {
    const token = signExportToken({
      organizationId: 'org_1',
      userId: 'user_1',
      expiresAt: now, // expiring exactly now is already past
    });
    expect(verifyExportToken(token, now)).toEqual({ ok: false, code: 'expired' });
  });

  it('refuses a forged payload: the signature does not follow', () => {
    const token = signExportToken({
      organizationId: 'org_1',
      userId: 'user_1',
      expiresAt: new Date(now.getTime() + 60 * 60 * 1000),
    });
    const [payload] = token.split('.');
    // Re-sign someone else's workspace onto a valid payload shape.
    const forged = `${Buffer.from(
      JSON.stringify({
        organizationId: 'org_other',
        userId: 'user_1',
        expiresAt: now.toISOString(),
      }),
    ).toString('base64url')}.${token.split('.')[1]}`;
    expect(verifyExportToken(forged, now)).toEqual({ ok: false, code: 'malformed' });
    expect(payload).toBeTruthy();
  });

  it('refuses junk without throwing', () => {
    expect(verifyExportToken('', now)).toEqual({ ok: false, code: 'malformed' });
    expect(verifyExportToken('no-dots-here', now)).toEqual({ ok: false, code: 'malformed' });
    expect(verifyExportToken('aGVsbG8.d29ybGQ', now)).toEqual({ ok: false, code: 'malformed' });
  });
});

describe('the export email', () => {
  it('says what the file holds, how long the link works, and what to do with it', async () => {
    const rendered = await renderEmail(
      ExportEmail({
        ownerName: 'Wren',
        workspaceName: 'Bird Seed',
        exportUrl: 'https://pigeon.test/api/export/token',
        expiresInWords: '24 hours',
      }),
    );
    expect(rendered.html).toContain('Your Bird Seed export is ready');
    expect(rendered.html).toContain('every conversation and message');
    expect(rendered.html).toContain('https://pigeon.test/api/export/token');
    // Interpolation splits the phrase in the html with comment markers, so
    // the whole-line pins read the plain-text render.
    expect(rendered.text).toContain('The link works for 24 hours, then it stops working.');
    expect(rendered.text).toContain('keep it somewhere safe');
    expect(rendered.text).toContain("If you didn't ask for this, ignore it");
  });
});
