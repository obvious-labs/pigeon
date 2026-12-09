/**
 * The dev-only fault switch route (decision 0010's checker mechanisms,
 * K-11's forceable failure): arms or clears the shared email fault and
 * the shared connector fault (W-59), so a checker can force a delivery
 * failure or an adapter revocation on a disposable venue and then walk
 * the UI's partial accounting, retry affordance, or Needs-attention
 * card in the UI.
 *
 * The gate lives in `sharedFaultDecision`, exported so its refusal is
 * unit-provable. It never exists on a deployed environment, so there
 * is no secret to leak — the 404 is the whole defense.
 */
import { getEnv } from '@/env';
import {
  armConnectorFault,
  connectorFaultState,
  resetConnectorFault,
} from '@/test-support/connector-faults';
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
    { kind?: string; message?: string; reset?: boolean; connector?: string } | undefined;
  if (body?.reset) {
    resetSharedFault();
    resetConnectorFault();
    return Response.json({ armed: false });
  }
  const kind = body?.kind;
  if (!kind || !KINDS.includes(kind as (typeof KINDS)[number])) {
    return Response.json(
      { error: `Pass {"kind":"down"} (one of ${KINDS.join(', ')}) or {"reset":true}.` },
      { status: 400 },
    );
  }
  // With a connector kind the fault targets that connector's connect flow
  // (W-59: the adapter revokes or fails mid-flow and the card turns to
  // Needs-attention); without one it fails the next gated email send.
  if (body?.connector) {
    armConnectorFault(body.connector, kind as (typeof KINDS)[number], body?.message);
    return Response.json({ armed: true, fault: connectorFaultState() });
  }
  armSharedFault(kind as (typeof KINDS)[number], body?.message);
  return Response.json({ armed: true, fault: sharedFaultState() });
}

export async function GET(): Promise<Response> {
  if (sharedFaultDecision(getEnv()) === 'refuse') {
    return new Response('Not found', { status: 404 });
  }
  return Response.json({
    armed: sharedFaultState() ?? connectorFaultState() ?? false,
  });
}
