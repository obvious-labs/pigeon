/**
 * The account menu's person, as the team prototype draws them (team.html):
 * their name over their role in the workspace, the open menu adding the
 * workspace's name. The signed-in person is built from the session by
 * `accountPersonFor`; DEMO_PERSON is only the shell's no-session fallback —
 * the Bird Seed demo workspace's signed-in Wren (Q-6).
 */

export const DEMO_PERSON = {
  name: 'Wren Castellanos',
  subtitle: 'Head of customers',
  initials: 'WC',
  workspace: 'Bird Seed',
  avatarFill: '#C9CFD9',
  avatarInk: '#15171C',
} as const;

/** The person the account trigger and both account menus draw. */
export interface ShellPerson {
  name: string;
  /** The line under the name: the person's job title, else their member role. */
  subtitle: string;
  initials: string;
  avatarFill: string;
  avatarInk: string;
  workspace: string;
}

/** The prototype's avatar pairs, cycled by the person's hash hue. */
const AVATAR_PALETTE = [
  { fill: '#C9CFD9', ink: '#15171C' },
  { fill: '#5B3FD9', ink: '#FFFFFF' },
  { fill: '#15171C', ink: '#F2F3EF' },
  { fill: '#F28C28', ink: '#15171C' },
  { fill: '#0B7A66', ink: '#FFFFFF' },
] as const;

function avatarFor(id: string): { fill: string; ink: string } {
  const hash = [...id].reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length] ?? AVATAR_PALETTE[0];
}

function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join('');
}

/**
 * The signed-in person from their session user and membership row. The
 * subtitle follows the team page's rule: the job title when the member has
 * one, otherwise their member role (Wren draws "Head of customers"; a new
 * invitee without a title draws their role).
 */
export function accountPersonFor(person: {
  /** The session user's id — seeds the avatar's hash hue. */
  id: string;
  name: string;
  /** The member's job title, null when they have none. */
  title: string | null;
  /** The member's role, the subtitle's fallback. */
  role: string;
  workspace: string;
}): ShellPerson {
  const colors = avatarFor(person.id);
  return {
    name: person.name,
    subtitle: person.title ?? person.role,
    initials: initialsOf(person.name),
    avatarFill: colors.fill,
    avatarInk: colors.ink,
    workspace: person.workspace,
  };
}
