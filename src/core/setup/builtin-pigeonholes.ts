/**
 * The eight built-in pigeonholes every new workspace starts with (W-8). The
 * seed's demo workspace draws its names, descriptions and colors from here;
 * a test keeps the two lists honest.
 */

export interface BuiltinPigeonhole {
  key: string;
  name: string;
  description: string;
  /** The tune page's marker color (W-47). */
  color: 'gray' | 'orange' | 'violet' | 'green' | 'ink';
  /** The tune page's autonomy label, before setup's leash choice overrides it. */
  defaultAutonomy: 'draft_only' | 'ask_first' | 'send' | 'never' | 'no_reply';
}

/**
 * The nameKey a built-in row carries. Readers address the built-ins by
 * hyphenated key (the visitor handoff's 'needs-a-human', Ami settings'
 * 'how-to'); the workspace seed writes the same shape, so setup creation
 * must too — an underscore key here made the widget handoff 503 in every
 * sign-up workspace (T7, 2026-12-09).
 */
export function builtinPigeonholeNameKey(key: string): string {
  return key.replace(/_/g, '-');
}

export const BUILTIN_PIGEONHOLES: BuiltinPigeonhole[] = [
  {
    key: 'bug',
    name: 'Bug',
    description: 'Something in the product is broken or behaving wrongly.',
    color: 'violet',
    defaultAutonomy: 'ask_first',
  },
  {
    key: 'billing',
    name: 'Billing',
    description: 'Charges, invoices, refunds, plans, and seats.',
    color: 'green',
    defaultAutonomy: 'ask_first',
  },
  {
    key: 'how_to',
    name: 'How-to',
    description: 'Someone wants to know how to do a thing that already exists.',
    color: 'orange',
    defaultAutonomy: 'send',
  },
  {
    key: 'feature_request',
    name: 'Feature request',
    description: 'Someone wants a thing that does not exist yet.',
    color: 'gray',
    defaultAutonomy: 'send',
  },
  {
    key: 'urgent',
    name: 'Urgent',
    description: 'A whole team is blocked, or data may be at risk.',
    color: 'ink',
    defaultAutonomy: 'draft_only',
  },
  {
    key: 'needs_a_human',
    name: 'Needs a human',
    description: 'Contracts, legal questions, or anyone upset twice.',
    color: 'violet',
    defaultAutonomy: 'never',
  },
  {
    key: 'kind_words',
    name: 'Kind words',
    description: 'Thanks and praise. Shared in the #wins channel in Slack.',
    color: 'green',
    defaultAutonomy: 'send',
  },
  {
    key: 'shooed',
    name: 'Shooed',
    description: 'Spam and cold sales pitches. Nobody is notified.',
    color: 'gray',
    defaultAutonomy: 'no_reply',
  },
];

/**
 * The autonomy a hole ships with (OD-9 S-2): a built-in's seed level, Draft
 * only for any hole added later (W-47 starts additions there). A hole still
 * sitting on this level was never individually tuned, so a release — first
 * or replayed — may set it; anything else is a decision made in Pigeonholes
 * settings and survives.
 */
export function seedAutonomyFor(nameKey: string): string {
  // The stored nameKey is the hyphenated form (the T7 convention), so the
  // lookup maps the built-in's underscore key to the row's shape first.
  return (
    BUILTIN_PIGEONHOLES.find((hole) => builtinPigeonholeNameKey(hole.key) === nameKey)
      ?.defaultAutonomy ?? 'draft_only'
  );
}
