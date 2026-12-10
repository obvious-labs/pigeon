/**
 * The dev-only fault switch route (decision 0010's checker mechanisms,
 * K-11's forceable failure): arms or clears the shared email fault, the
 * shared connector fault (W-59), the billing decline (W-74's forced
 * decline), the shared AI-model fault (W-33/W-37's model down), and the
 * credential revoke (a stored key corrupted so the real decryption path
 * marks the connector needs-attention), so a checker can force a
 * delivery failure, an adapter revocation, a declined payment, a down
 * model, or a revoked credential on a disposable venue and then walk the
 * state it produces in the UI. The body picks the fault: `target:
 * "billing"` declines the next payment attempt (kind "decline" or
 * "declined" — both arm the same switch), `target: "ami"` fails
 * every gated Ami model call, `target: "credential"` with a
 * `connector` kind and `organizationId` corrupts that one workspace's
 * stored credential, a bare `connector` name faults that connector's
 * connect flow, and anything else (the default) scripts the email
 * provider.
 *
 * The gate lives in `sharedFaultDecision`, exported so its refusal is
 * unit-provable. Sandbox arms with ALLOW_FAULT_SWITCHES; preview arms
 * only with ALLOW_PREVIEW_FAULT_SWITCHES; production never exists — the
 * 404 is the whole defense, so there is no secret to leak.
 */
import { getDb } from '@/db';
import { getEnv } from '@/env';
import { CONNECTOR_KINDS, type ConnectorKind } from '@/core/shared/enums';
import {
  armConnectorCredentialRevoke,
  connectorCredentialRevokeState,
  resetConnectorCredentialRevoke,
} from '@/core/connectors/credential-faults';
import {
  armConnectorFault,
  connectorFaultState,
  resetConnectorFault,
} from '@/core/connectors/connector-faults';
import { amiFaultState, armAmiFault, resetAmiFault } from '@/emulated/ami-faults';
import {
  armBillingDecline,
  armSharedFault,
  billingDeclineArmedState,
  resetBillingDecline,
  resetSharedFault,
  sharedFaultDecision,
  sharedFaultState,
} from '@/emulated/shared-faults';

const KINDS = ['down', 'refused', 'declined', 'revoked'] as const;

/**
 * The credential-revoke arm: validates the request names a real connector
 * kind and a workspace, then corrupts that one row's stored credential
 * through the real decryption-failure path. Extracted so POST reads as a
 * dispatch.
 */
async function armCredentialRevokeFault(
  body: { connector?: string; organizationId?: string },
): Promise<Response> {
  const kind = body.connector;
  const organizationId = body.organizationId?.trim();
  if (
    !kind ||
    !organizationId ||
    !CONNECTOR_KINDS.includes(kind as (typeof CONNECTOR_KINDS)[number])
  ) {
    return Response.json(
      {
        error:
          'A credential fault takes {"target":"credential","connector":"stripe","organizationId":"<workspace id>"} (connector one of ' +
          CONNECTOR_KINDS.join(', ') +
          ').',
      },
      { status: 400 },
    );
  }
  const outcome = await armConnectorCredentialRevoke(getDb(), {
    organizationId,
    kind: kind as ConnectorKind,
  });
  if (!outcome.armed) {
    return Response.json(
      { armed: false, reason: outcome.reason },
      { status: outcome.reason === 'missing_row' ? 404 : 409 },
    );
  }
  return Response.json({ armed: true, fault: connectorCredentialRevokeState() });
}

/**
 * The billing fault's kind spelling: the route documents `decline` (the
 * verb the payload performs) while the shared FaultKind union spells it
 * `declined` (the past tense every fault kind uses). Both are accepted
 * and normalized, so either spelling arms the same switch.
 */
const BILLING_KIND_ALIASES: Record<string, (typeof KINDS)[number]> = {
  decline: 'declined',
  declined: 'declined',
};

export async function POST(request: Request): Promise<Response> {
  if (sharedFaultDecision(getEnv()) === 'refuse') {
    return new Response('Not found', { status: 404 });
  }
  const body = (await request.json().catch(() => undefined)) as
    | {
        kind?: string;
        message?: string;
        reset?: boolean;
        connector?: string;
        target?: string;
        organizationId?: string;
      }
    | undefined;
  if (body?.reset) {
    resetSharedFault();
    resetConnectorFault();
    resetBillingDecline();
    resetAmiFault();
    resetConnectorCredentialRevoke();
    return Response.json({ armed: false });
  }
  if (body?.target === 'credential') {
    return armCredentialRevokeFault(body);
  }
  const kind = body?.kind;
  // The billing fault accepts both spellings of its kind (see the alias
  // table) — normalize before the shared KINDS gate, which only knows
  // `declined`.
  const billingKind = kind ? BILLING_KIND_ALIASES[kind] : undefined;
  const isBilling = body?.target === 'billing';
  if (!kind || (!KINDS.includes(kind as (typeof KINDS)[number]) && !isBilling)) {
    return Response.json(
      { error: `Pass {"kind":"down"} (one of ${KINDS.join(', ')}) or {"reset":true}.` },
      { status: 400 },
    );
  }
  // With a connector kind the fault targets that connector's connect flow
  // (W-59: the adapter revokes or fails mid-flow and the card turns to
  // Needs-attention); with target "billing" it declines the billing
  // double's next payment attempt (W-74: a checkout's first payment or a
  // retry fails once); with target "ami" it fails every gated Ami model
  // call (W-33/W-37: the model is down — the double's own failure mode,
  // decision 0005); without either it fails the next gated email send.
  if (body?.connector) {
    armConnectorFault(body.connector, kind as (typeof KINDS)[number], body?.message);
    return Response.json({ armed: true, fault: connectorFaultState() });
  }
  if (isBilling) {
    if (!billingKind) {
      return Response.json(
        { error: `A billing fault takes kind "decline" (or "declined"), or {"reset":true}.` },
        { status: 400 },
      );
    }
    armBillingDecline();
    return Response.json({ armed: true, fault: { kind: billingKind, target: 'billing' } });
  }
  if (body?.target === 'ami') {
    armAmiFault(kind as (typeof KINDS)[number], body?.message);
    return Response.json({ armed: true, fault: { kind, target: 'ami' } });
  }
  armSharedFault(kind as (typeof KINDS)[number], body?.message);
  return Response.json({ armed: true, fault: sharedFaultState() });
}

export async function GET(): Promise<Response> {
  if (sharedFaultDecision(getEnv()) === 'refuse') {
    return new Response('Not found', { status: 404 });
  }
  return Response.json({
    armed: sharedFaultState() ?? connectorFaultState() ?? amiFaultState() ?? false,
    billingDeclineArmed: billingDeclineArmedState(),
    amiFaultArmed: amiFaultState() ?? false,
    connectorCredentialRevoke: connectorCredentialRevokeState() ?? false,
  });
}
