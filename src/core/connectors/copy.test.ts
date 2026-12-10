import { describe, expect, it } from 'vitest';

import {
  buildWidgetSnippet,
  CARD_DESCRIPTION,
  COMING_SOON_CARDS,
  CONNECT_AGAIN_LABEL,
  CONNECTOR_KINDS,
  CONNECTOR_NAMES,
  GOOGLE_UNVERIFIED_CLICK,
  GOOGLE_UNVERIFIED_EXPECTED,
  GOOGLE_UNVERIFIED_PRIVACY_HREF,
  GOOGLE_UNVERIFIED_PRIVACY_LABEL,
  GOOGLE_UNVERIFIED_SAFE,
  GOOGLE_UNVERIFIED_WARNING,
  githubConnectFlagWords,
  needsAttentionLine,
  normalizeSiteOrigin,
  NEST_ITEMS,
  nestLeaderLine,
  NOT_CONNECTED_ASK,
  parseSiteList,
  parseStarterPrompts,
  slackConnectFlagWords,
  STRIPE_KEY_HINT,
  STRIPE_WILL_ASK,
  STRIPE_WILL_NEVER,
  WIDGET_PROMPTS_TOO_MANY,
  WIDGET_SITES_LEAD,
} from './copy';
import { connectIncompleteWords } from '@/core/shared/error-words';

describe('connector copy (W-50)', () => {
  it('names all six connectors with a not-connected ask line each', () => {
    expect(CONNECTOR_KINDS).toHaveLength(6);
    for (const kind of CONNECTOR_KINDS) {
      expect(CONNECTOR_NAMES[kind].length).toBeGreaterThan(0);
      expect(NOT_CONNECTED_ASK[kind].startsWith('Asks for:')).toBe(true);
      expect(CARD_DESCRIPTION[kind].length).toBeGreaterThan(0);
    }
  });

  it('lists Sentry and Linear as coming soon, not nest items', () => {
    expect(COMING_SOON_CARDS.map((card) => card.name).sort()).toEqual(['Linear', 'Sentry']);
    expect(NEST_ITEMS.map((item) => item.name).sort()).toEqual([
      'HubSpot',
      'Jira',
      'PagerDuty',
      'Zendesk import',
    ]);
    // CK-3: the nest items carry no built-in vote counts — the counts the
    // screens display come from the connector_vote rows alone.
    expect(NEST_ITEMS.every((item) => !('votes' in item))).toBe(true);
  });

  describe('nestLeaderLine (CK-3)', () => {
    it('admits an empty vote count instead of inventing a leader', () => {
      const line = nestLeaderLine(NEST_ITEMS.map((item) => ({ name: item.name, votes: 0 })));
      expect(line).toBe(
        'No votes yet. The most wanted one ships next — vote from the Connectors page in your workspace.',
      );
    });

    it('names the real leader with the real count', () => {
      const line = nestLeaderLine([
        { name: 'Jira', votes: 3 },
        { name: 'PagerDuty', votes: 1 },
        { name: 'HubSpot', votes: 0 },
        { name: 'Zendesk import', votes: 0 },
      ]);
      expect(line).toBe(
        'The Jira connector is ahead with 3 votes. Vote from the Connectors page in your workspace.',
      );
    });

    it('names every tied connector honestly, with singular votes', () => {
      const line = nestLeaderLine([
        { name: 'Jira', votes: 1 },
        { name: 'PagerDuty', votes: 1 },
        { name: 'HubSpot', votes: 0 },
        { name: 'Zendesk import', votes: 0 },
      ]);
      expect(line).toBe(
        'Jira and PagerDuty are tied with 1 vote each. Vote from the Connectors page in your workspace.',
      );
    });
  });
});

describe('the Stripe permission dialog (W-54)', () => {
  it('says what Pigeon will ask and never do', () => {
    expect(STRIPE_WILL_ASK).toHaveLength(2);
    expect(STRIPE_WILL_NEVER).toEqual(['Charge a card or change a plan']);
  });

  it('tells the reader to prefer rk_test_ over sk_', () => {
    expect(STRIPE_KEY_HINT).toContain('rk_test_');
    expect(STRIPE_KEY_HINT).toContain('sk_');
  });
});

describe('normalizeSiteOrigin (W-57)', () => {
  it('strips scheme, path, port and case', () => {
    expect(normalizeSiteOrigin('https://app.birdseed.example/chat?x=1')).toBe(
      'app.birdseed.example',
    );
    expect(normalizeSiteOrigin('http://Docs.BirdSeed.example:3000')).toBe('docs.birdseed.example');
    expect(normalizeSiteOrigin('docs.birdseed.example')).toBe('docs.birdseed.example');
  });

  it('refuses lines without a dot and blank lines', () => {
    expect(normalizeSiteOrigin('localhost')).toBeNull();
    expect(normalizeSiteOrigin('   ')).toBeNull();
  });
});

describe('parseSiteList (W-57)', () => {
  it('collects unique origins and reports bad lines', () => {
    const parsed = parseSiteList('a.example\n\nhttps://b.example/\nlocalhost\na.example');
    expect(parsed.sites).toEqual(['a.example', 'b.example']);
    expect(parsed.invalid).toEqual(['localhost']);
  });
});

describe('parseStarterPrompts (W-57)', () => {
  it('keeps up to three short prompts', () => {
    expect(parseStarterPrompts('Where is my order?\n\nReset my password')).toEqual({
      ok: true,
      prompts: ['Where is my order?', 'Reset my password'],
    });
  });

  it('refuses more than three', () => {
    const parsed = parseStarterPrompts('1\n2\n3\n4');
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.error).toBe(WIDGET_PROMPTS_TOO_MANY);
  });

  it('refuses a prompt over 80 characters', () => {
    const parsed = parseStarterPrompts('x'.repeat(81));
    expect(parsed.ok).toBe(false);
  });
});

describe('buildWidgetSnippet (W-57)', () => {
  it('renders the script tag with the key', () => {
    expect(buildWidgetSnippet('https://app.example/widget.js', 'key123')).toBe(
      '<script src="https://app.example/widget.js" data-key="key123" async></script>',
    );
  });
});

describe('the Needs-attention card (W-59)', () => {
  it('labels the button "Connect … again", as the prototype draws Stripe\'s', () => {
    expect(CONNECT_AGAIN_LABEL('stripe')).toBe('Connect Stripe again');
  });

  it("carries the prototype's revoked words", () => {
    expect(needsAttentionLine('stripe')).toBe(
      'Access was revoked in Stripe / nothing is read until you connect again',
    );
  });
});

describe('the Allowed-sites helper (Q-10)', () => {
  it('never leaks a literal {origin} placeholder into the copy', () => {
    expect(WIDGET_SITES_LEAD).not.toContain('{origin}');
  });

  it('tells the truth about an empty allow-list (CK-3)', () => {
    // The widget's own check refuses every visitor on an empty list — the
    // hint must never say a made-up domain is allowed instead.
    expect(WIDGET_SITES_LEAD).toBe(
      'Only these domains, and their subdomains, can show your chat. One per line. An empty list lets no site show the chat.',
    );
  });
});

describe('slackConnectFlagWords (the slack-failed landing, Dec 10)', () => {
  it('says the designed words for every reason code the callback redirects with', () => {
    // Decline is a decision, not a fault: no "could not be connected".
    expect(slackConnectFlagWords('declined')).toBe(
      "You left Slack's permission screen without allowing, so nothing was connected. Start again from Slack's card.",
    );
    expect(slackConnectFlagWords('session_ended')).toBe(
      'Your sign-in ended during the Slack connection. Nothing was connected. Sign in again, then connect Slack from its card.',
    );
    expect(slackConnectFlagWords('state_expired')).toBe(
      "The Slack connection expired before it finished. Nothing was connected. Start again from Slack's card.",
    );
    for (const code of ['state_malformed', 'state_forged', 'state_invalid']) {
      expect(slackConnectFlagWords(code)).toBe(
        "That Slack connection could not be verified. Nothing was connected. Start again from Slack's card.",
      );
    }
    expect(slackConnectFlagWords('wrong_workspace')).toBe(
      'That connection was started in a different workspace. Nothing was connected. Start the connection from this workspace.',
    );
    expect(slackConnectFlagWords('exchange_failed')).toBe(
      "Slack did not complete the connection. Nothing was connected. Try again from Slack's card.",
    );
    expect(slackConnectFlagWords('not_configured')).toBe(
      'Slack is not configured in this environment yet.',
    );
  });

  it('falls back to the honest generic sentence for an unknown or absent code', () => {
    const generic =
      'Slack could not be connected just now. Nothing was connected. Try again from its card.';
    expect(slackConnectFlagWords(undefined)).toBe(generic);
    expect(slackConnectFlagWords('unexpected')).toBe(generic);
  });
});

describe('githubConnectFlagWords (the github-failed landing, GH-2)', () => {
  it('says the designed words for every reason code the callback redirects with', () => {
    for (const code of [
      'no_usable_installation',
      'ambiguous_installation',
      'unverified_return',
      'installation_not_listed',
    ]) {
      const words = githubConnectFlagWords(code);
      expect(words.length).toBeGreaterThan(0);
      // Q-5's pattern: what happened, what was kept honestly, one thing to do.
      expect(words).toContain('Nothing was connected.');
    }
  });

  it('falls back to the honest generic sentence for an unknown or absent code', () => {
    expect(githubConnectFlagWords(undefined)).toBe(connectIncompleteWords('GitHub'));
    expect(githubConnectFlagWords('some_new_code')).toBe(connectIncompleteWords('GitHub'));
  });

  it('keeps the copy rules: American English, no em dashes, curly apostrophes', () => {
    for (const code of [
      'no_usable_installation',
      'ambiguous_installation',
      'unverified_return',
      'installation_not_listed',
    ]) {
      const words = githubConnectFlagWords(code);
      expect(words).not.toContain('—');
      expect(words).not.toMatch(/[a-z]'[a-z]/);
    }
  });
});

/** The Gmail card's unverified-app preparation (todo_CeWSYDVo): the alert's
 * key sentences and the Q-5/Q-10 copy rules, pinned so a wording drift is a
 * failing test, not a silent change to what people read before a scary
 * redirect. */
describe('the Google unverified-app alert copy (todo_CeWSYDVo)', () => {
  const sentences = [
    GOOGLE_UNVERIFIED_WARNING,
    GOOGLE_UNVERIFIED_EXPECTED,
    GOOGLE_UNVERIFIED_CLICK,
    GOOGLE_UNVERIFIED_SAFE,
    GOOGLE_UNVERIFIED_PRIVACY_LABEL,
  ];

  it('names the warning, the pending verification, the click path, and why it is safe', () => {
    expect(GOOGLE_UNVERIFIED_WARNING).toContain('Pigeon is not verified');
    expect(GOOGLE_UNVERIFIED_EXPECTED).toContain(
      'expected while Google’s verification of Pigeon is still pending',
    );
    expect(GOOGLE_UNVERIFIED_CLICK).toContain('Advanced');
    expect(GOOGLE_UNVERIFIED_CLICK).toContain('Go to trypigeon.app (unsafe)');
    expect(GOOGLE_UNVERIFIED_SAFE).toContain('never used to train models or sold');
    expect(GOOGLE_UNVERIFIED_PRIVACY_LABEL).toBe('The privacy page has the details.');
    expect(GOOGLE_UNVERIFIED_PRIVACY_HREF).toBe('/privacy');
  });

  it('keeps the copy rules: American English, no em dashes, curly apostrophes', () => {
    for (const sentence of sentences) {
      expect(sentence.includes('—')).toBe(false);
      expect(sentence.includes("'")).toBe(false);
    }
    expect(GOOGLE_UNVERIFIED_WARNING.includes('Google’s')).toBe(true);
    expect(GOOGLE_UNVERIFIED_EXPECTED.includes('Google’s')).toBe(true);
  });
});
