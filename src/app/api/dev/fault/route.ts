/**
 * The dev-only fault switch route (decision 0010's checker mechanisms,
 * K-11's forceable failure): arms or clears the shared email fault, so a
 * checker can force a delivery failure on a disposable venue and then
 * walk the partial accounting and retry affordance in the UI.
 *
 * The gate lives in `sharedFaultDecision`, exported so its refusal is
 * unit-provable. It never exists on a deployed environment, so there is
 * no secret to leak — the 404 is the whole defense.
 */
import { getEnv } from '@/env';
import {
  armSharedFault,
  resetSharedFault,
  sharedFaultDecision,
  sharedFaultState,
} from '@/test-support/shared-faults';

const KINDS = ['down', 'refused', 'declined', 'revoked'] as const;

export async function POST(request: Request): Promise<Response> {
  if (sharedFaultDecision(getEnv()) === 'refuse') {
    return new Response('Not found', { status: 404 });
  }
  const body = (await request.json().catch(() => undefined)) as
    { kind?: string; message?: string; reset?: boolean } | undefined;
  if (body?.reset) {
    resetSharedFault();
    return Response.json({ armed: false });
  }
  const kind = body?.kind;
  if (!kind || !KINDS.includes(kind as (typeof KINDS)[number])) {
    return Response.json(
      { error: `Pass {"kind":"down"} (one of ${KINDS.join(', ')}) or {"reset":true}.` },
      { status: 400 },
    );
  }
  armSharedFault(kind as (typeof KINDS)[number], body?.message);
  return Response.json({ armed: true, fault: sharedFaultState() });
}

export async function GET(): Promise<Response> {
  if (sharedFaultDecision(getEnv()) === 'refuse') {
    return new Response('Not found', { status: 404 });
  }
  return Response.json({ armed: sharedFaultState() ?? false });
}
