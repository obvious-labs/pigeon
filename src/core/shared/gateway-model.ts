/**
 * The hosted model's public name (the owner's Dec 10 spec, R3): the pricing
 * card, the Questions section and the Good to know block all read the same
 * value the gateway calls, mapped to a display name in one small table, so
 * the site cannot drift from what actually runs. Never type the name into a
 * page by hand: change AI_GATEWAY_MODEL (or the default below) and add its
 * display name here.
 */

/** The model id used when AI_GATEWAY_MODEL is unset. The gateway module
 * imports this, so one place owns the default and the site reads it too. */
export const DEFAULT_GATEWAY_MODEL = 'openai/gpt-4.1-mini';

/**
 * Model id to public display name. A hosted deployment's AI_GATEWAY_MODEL
 * must appear here: an unmapped id falls back to the raw id on screen, and
 * gateway-model.test.ts fails until a name is added.
 */
const MODEL_DISPLAY_NAMES: Readonly<Record<string, string>> = {
  // The hosted deployment's pinned model (read from the Vercel project's
  // AI_GATEWAY_MODEL on December 10, 2026).
  'zai/glm-5.3-flashx': 'GLM 5.3 FlashX',
  // The code default, so a fork running the default still names its model.
  'openai/gpt-4.1-mini': 'GPT-4.1 mini',
};

/**
 * The model id the hosted deployment runs: AI_GATEWAY_MODEL when set, else
 * the default. The same resolution the gateway request path uses
 * (options.model ?? DEFAULT_GATEWAY_MODEL), so the site names exactly what
 * answers.
 */
export function hostedModelId(aiGatewayModel: string | undefined): string {
  return aiGatewayModel ?? DEFAULT_GATEWAY_MODEL;
}

/**
 * The public display name for a model id. An id with no display name shows
 * the raw id (honest, if ugly) and the unit test fails so someone adds the
 * name.
 */
export function modelDisplayName(modelId: string): string {
  return MODEL_DISPLAY_NAMES[modelId] ?? modelId;
}
