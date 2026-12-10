/**
 * The Ami data the edges may see, re-exported through core (OD4-11):
 * app and features reach the data layer only through core — never by
 * importing src/data-access directly.
 */
export {
  countPartnershipPitchesInHowTo,
  getAmiDayStats,
  getLatestPauseEntry,
  getOrganizationRow,
  listHouseRules,
  listMemberNames,
  listPigeonholeNameKeys,
  listPigeonholesWithOwners,
  listWorkspaceActivity,
} from '@/data-access/ami';
export type { ActivityRow } from '@/data-access/ami';
