/**
 * The inbox data the edges may see, re-exported through core (OD4-11):
 * app and features reach the data layer only through core — never by
 * importing src/data-access directly.
 */
export {
  getConnectorByWidgetKey,
  getConnectorByKind,
  getConversation,
  getHandoffForConversation,
  getPigeonholeById,
} from '@/data-access/inbox';
export type { CustomerEarlierConversation } from '@/data-access/inbox';
