/**
 * The customer data the edges may see, re-exported through core:
 * app and features reach the data layer only through core — never by
 * importing src/data-access directly.
 */
export { countCustomerConversations } from '@/data-access/customers';
