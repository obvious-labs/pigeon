/**
 * The team data the edges may see, re-exported through core (OD4-11):
 * app and features reach the data layer only through core — never by
 * importing src/data-access directly.
 */
export {
  findMemberByEmail,
  getInvitationDetail,
  listMembersWithUsers,
  listPendingInvitations,
} from '@/data-access/team';
