import { type AdapterMode } from '../modes';
import { createAmiDouble } from '@/emulated/ami-double';
import { createGatewayAmiModel } from './gateway';
import type { ConnectorLookup } from './lookup';
import type { AmiModel, AmiReadingMode } from './types';

/**
 * Mode dispatch (decision 0005): emulated is the default everywhere but a
 * production deploy. The emulated model is the scripted double from
 * src/emulated; the real model calls the Vercel AI Gateway (decision
 * 0005), with the gateway key and model id passed in from validated env.
 *
 * (D-07): a real mode no longer demands credentials here. The
 * gateway request itself falls back to Vercel OIDC when no key is given,
 * and the model id defaults (DEFAULT_GATEWAY_MODEL) — AI_GATEWAY_MODEL is
 * the only AI setting, and even it is optional. Failures surface at request
 * time (gatewayBearer), loudly, never as a silent fallback to the double.
 *
 * `lookup` is the real connector-lookup adapter (W-22):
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
    /** What the workspace lets Ami read (issue #333); the gateway defaults to redact. */
    readingMode?: AmiReadingMode;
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
  const model = createGatewayAmiModel(
    {
      apiKey: options?.apiKey,
      model: options?.model,
      pigeonholes: options?.pigeonholes ?? [],
      readingMode: options?.readingMode,
    },
    mode,
  );
  if (!options?.lookup) return model;
  return { ...model, lookup: options.lookup };
}
