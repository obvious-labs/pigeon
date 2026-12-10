/**
 * Layer-neutral words the Partnerships suggestion matches on (CK-3):
 * shared so the data-access count and the suggestion's sentence draw from
 * one definition. Pure functions only.
 */

/**
 * Whether one message reads like a partnership pitch (CK-3): the words a
 * pitch uses — integrations, working together, revenue sharing — matched
 * on word boundaries so "partner" does not catch "apartment".
 */
export function isPartnershipPitch(text: string): boolean {
  return /\b(partnership|partner(?:s|ship)?|integrat(?:e|ion|ions)|collaborat(?:e|ion)|work together|join forces|team up|co-marketing|affiliate|revenue share)\b/i.test(
    text,
  );
}
