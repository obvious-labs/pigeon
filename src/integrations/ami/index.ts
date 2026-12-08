import { type AdapterMode } from '../modes';
import { createAmiDouble } from '@/test-support/ami-double';
import { createGatewayAmiModel } from './gateway';
import type { AmiModel } from './types';

/**
 * Mode dispatch (decision 0005): emulated is the default everywhere but a
 * production deploy. The emulated model is the scripted double from
 * src/test-support; the real model calls the Vercel AI Gateway (decision
 * 0005), with the gateway key and model id passed in from validated env.
 */
export function createAmiModel(
  mode: AdapterMode,
  emulated?: AmiModel,
  options?: {
    apiKey?: string;
    model?: string;
    pigeonholes?: { id: string; name: string; description: string }[];
  },
): AmiModel {
  if (mode === 'emulated') {
    if (emulated) return emulated;
    // The double echoes the pigeonhole id it is configured with; give it a
    // real one when the caller has a hole list, so setup tallies resolve.
    const first = options?.pigeonholes?.[0]?.id;
    return createAmiDouble(first ? { sorting: { pigeonholeId: first, confidence: 95 } } : {});
  }
  if (!options?.apiKey || !options.model) {
    // A missing credential must fail loudly, not silently fall back to the double.
    throw new Error(
      'The real Ami model needs an AI gateway key and model id (AI_GATEWAY_API_KEY, AI_GATEWAY_MODEL). ' +
        'Set them in this environment, or run setup in emulated mode.',
    );
  }
  return createGatewayAmiModel(
    {
      apiKey: options.apiKey,
      model: options.model,
      pigeonholes: options.pigeonholes ?? [],
    },
    mode,
  );
}
