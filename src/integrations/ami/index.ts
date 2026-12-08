import { AdapterNotImplementedError } from '../errors';
import { type AdapterMode } from '../modes';
import { createAmiDouble } from '@/test-support/ami-double';
import type { AmiModel } from './types';

/**
 * Mode dispatch (decision 0008): emulated is the default everywhere but a
 * production deploy. The emulated model is the scripted double from
 * src/test-support; the real gateway model is pinned by the AI adapter
 * package (decision 0005).
 */
export function createAmiModel(mode: AdapterMode, emulated?: AmiModel): AmiModel {
  if (mode === 'emulated') return emulated ?? createAmiDouble();
  throw new AdapterNotImplementedError('Ami model', mode);
}
