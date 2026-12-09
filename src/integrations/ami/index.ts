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
    // The double classifies the message text against the workspace's hole
    // names and descriptions — the same inputs the real model sorts from —
    // instead of echoing one fixed hole (C-1, T12: pinned to pigeonholes[0],
    // the seed's Bug, it sorted every emulated arrival into Bug 5/5). A hole
    // list is also required so the double never answers an unknown id.
    return createAmiDouble(
      options?.pigeonholes?.length ? { pigeonholes: options.pigeonholes } : {},
    );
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
