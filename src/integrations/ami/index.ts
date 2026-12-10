import { type AdapterMode } from '../modes';
import { createAmiDouble } from '@/emulated/ami-double';
import { createGatewayAmiModel } from './gateway';
import type { ConnectorLookup } from './lookup';
import type { AmiModel } from './types';

/**
 * Mode dispatch (decision 0005): emulated is the default everywhere but a
 * production deploy. The emulated model is the scripted double from
 * src/emulated; the real model calls the Vercel AI Gateway (decision
 * 0005), with the gateway key and model id passed in from validated env.
 *
 * `lookup` is the real connector-lookup adapter (W-22, todo_JIh9oJ6x):
 * the workspace's connected credentials gathered by the caller, replacing
 * the gateway model's refusal. The gateway model only classifies and
 * drafts; fact-gathering rides the caller, which knows the workspace's
 * connected tools — the same division the emulated double keeps (its
 * lookup answers the configured scripted facts). Real modes without one
 * keep the gateway model's honest refusal.
 */
export function createAmiModel(
  mode: AdapterMode,
  emulated?: AmiModel,
  options?: {
    apiKey?: string;
    model?: string;
    pigeonholes?: { id: string; name: string; description: string }[];
    lookup?: ConnectorLookup;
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
  const model = createGatewayAmiModel(
    {
      apiKey: options.apiKey,
      model: options.model,
      pigeonholes: options.pigeonholes ?? [],
    },
    mode,
  );
  if (!options.lookup) return model;
  return { ...model, lookup: options.lookup };
}
