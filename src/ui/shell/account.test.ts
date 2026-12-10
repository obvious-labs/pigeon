import { createElement } from 'react';
import { prerender } from 'react-dom/static';
import { describe, expect, it } from 'vitest';

import { Sidebar } from './Sidebar';
import { DEMO_PERSON, accountPersonFor } from './account';

/**
 * The account menu draws the signed-in person (Q-7: every signed-in page's
 * frame shows who is signed in), never a hardcoded demo identity. The
 * session person is built here and drawn by Sidebar's trigger and menu;
 * DEMO_PERSON is only the no-session fallback the seed calls for (Q-6's
 * Bird Seed demo workspace's signed-in Wren).
 */

async function renderSidebar(props: Parameters<typeof Sidebar>[0]) {
  const { prelude } = await prerender(createElement(Sidebar, props));
  let html = '';
  const reader = prelude.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    html += new TextDecoder().decode(value);
  }
  return html;
}

const kwame = accountPersonFor({
  id: 'usr-kwame',
  name: 'Kwame Oyelaran',
  title: 'Founding engineer',
  role: 'member',
  workspace: 'Bird Seed',
});

describe('accountPersonFor', () => {
  it('builds the person from the session user and their membership', () => {
    expect(kwame).toEqual({
      name: 'Kwame Oyelaran',
      subtitle: 'Founding engineer',
      initials: 'KO',
      avatarFill: expect.any(String),
      avatarInk: expect.any(String),
      workspace: 'Bird Seed',
    });
  });

  it('falls back to the member role when the member has no job title', () => {
    const invitee = accountPersonFor({
      id: 'usr-new',
      name: 'New Teammate',
      title: null,
      role: 'member',
      workspace: 'Bird Seed',
    });
    expect(invitee.subtitle).toBe('member');
    expect(invitee.initials).toBe('NT');
  });

  it('colors the avatar from the person id, matching the team page', () => {
    const wren = accountPersonFor({
      id: 'usr-wren',
      name: 'Wren Castellanos',
      title: 'Head of customers',
      role: 'owner',
      workspace: 'Bird Seed',
    });
    // The demo person's drawn pair (team.html) is the palette entry the
    // seeded demo workspace's Wren hashes to.
    expect(wren.avatarFill).toBe(DEMO_PERSON.avatarFill);
    expect(wren.avatarInk).toBe(DEMO_PERSON.avatarInk);
  });
});

describe('the account menu label', () => {
  it('draws the signed-in person, not the demo person', async () => {
    const html = await renderSidebar({
      activeView: 'inbox',
      onSignOut: async () => {},
      person: kwame,
    });
    expect(html).toContain('Kwame Oyelaran');
    expect(html).toContain('Founding engineer');
    expect(html).not.toContain(DEMO_PERSON.name);
  });

  it("names the signed-in person in the trigger and the menu's label", async () => {
    const html = await renderSidebar({
      activeView: 'inbox',
      onSignOut: async () => {},
      person: kwame,
    });
    // The trigger's visible words (initials, name, role) are its accessible
    // name — no aria-label override (WCAG 2.5.3, label-content-name-mismatch).
    expect(html).toContain('Kwame Oyelaran');
    expect(html).toContain('pg-me-trigger');
    expect(html).not.toContain('aria-label="Kwame Oyelaran, account menu"');
  });

  it('draws the demo person only when no session person was passed', async () => {
    const html = await renderSidebar({
      activeView: 'inbox',
      onSignOut: async () => {},
    });
    expect(html).toContain(DEMO_PERSON.name);
    expect(html).toContain(DEMO_PERSON.subtitle);
  });
});
