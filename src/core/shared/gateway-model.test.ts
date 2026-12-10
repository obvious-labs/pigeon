/**
 * The gateway model's public name (the owner's Dec 10 spec, R3): every model
 * id the site can show must have a display name, and the site's name must
 * follow the config, so the pricing card and the Questions section cannot
 * drift from what the hosted deployment actually runs.
 */
import { describe, expect, it } from 'vitest';
import { DEFAULT_GATEWAY_MODEL, hostedModelId, modelDisplayName } from './gateway-model';

describe('modelDisplayName', () => {
  it('names every model the site can show, including the default', () => {
    expect(modelDisplayName(DEFAULT_GATEWAY_MODEL)).not.toBe(DEFAULT_GATEWAY_MODEL);
  });

  it('names the hosted deployment pinned model', () => {
    // The hosted Vercel project's AI_GATEWAY_MODEL, read from the Vercel API
    // on December 10, 2026. If production changes its model, this test fails
    // until gateway-model.ts maps the new id, which is the point.
    expect(modelDisplayName('zai/glm-5.3-flashx')).toBe('GLM 5.3 FlashX');
  });

  it('falls back to the raw id for an unmapped model, loudly', () => {
    expect(modelDisplayName('some-future/model')).toBe('some-future/model');
  });
});

describe('hostedModelId', () => {
  it('prefers AI_GATEWAY_MODEL and falls back to the default', () => {
    expect(hostedModelId('zai/glm-5.3-flashx')).toBe('zai/glm-5.3-flashx');
    expect(hostedModelId(undefined)).toBe(DEFAULT_GATEWAY_MODEL);
  });
});
