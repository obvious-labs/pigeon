/**
 * The background kicks (DB-3, OD-11 decision D-04): Vercel Hobby runs a
 * cron at most once a day, so the freshness-sensitive sweeps ride the
 * requests that already exist instead of the clock — every intake request
 * (a customer message) and every send approval gives the pipeline its
 * beat, through `after()` (decision 0007's serverless primitive). The
 * daily crons (`ami-catch-up`, `gmail-sync`, `flock-landings`) catch up
 * whatever a quiet day missed.
 */
import type { AnyDb } from '@/data-access/types';
import { dispatchDueDrafts } from '@/core/ami/send';
import { amiLiveConnectorsForOrganization } from '@/core/ami/connectors';
import { checkAllFlockLandings } from '@/core/flocks/landings';
import { flockLandingsConnectors } from '@/core/flocks/connectors';
import { AMI_COPY } from '@/core/ami/copy';

/**
 * One undo window plus a second: a pending send created by the very
 * request that kicked this sweep is due when the second flush runs.
 */
export const INTAKE_KICK_WAIT_MS = (AMI_COPY.undoWindowSeconds + 1) * 1000;

/** Test seam: the real kick waits the undo window out; a test skips the wait. */
export interface KickOptions {
  waitMs?: number;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * The send kick (DB-3): flush the already-due sends, wait out the undo
 * window, flush again so a send this very request approved (a person's
 * approve click, the composer, a Send-autonomy draft from intake) goes
 * out within that window instead of waiting for the next beat.
 */
export async function runSendKick(db: AnyDb, options: KickOptions = {}): Promise<void> {
  for (const phase of ['due now', 'after the undo window'] as const) {
    try {
      await dispatchDueDrafts(db, amiLiveConnectorsForOrganization);
    } catch (error) {
      // A failed kick logs and waits for the next beat; it never fails
      // the request that kicked it.
      console.error(`send kick (${phase}): the dispatch sweep failed.`, error);
    }
    await wait(options.waitMs ?? INTAKE_KICK_WAIT_MS);
  }
}

/**
 * The intake kicks (DB-3): the send kick, then the flock landing check —
 * K-9's within-minutes landing rides the same beat, and the daily cron
 * covers a workspace that goes quiet. Called through `after()` from every
 * intake edge; each sweep is its own guard, so one failure never takes
 * the others down.
 */
export async function runIntakeKicks(db: AnyDb, options: KickOptions = {}): Promise<void> {
  await runSendKick(db, options);
  try {
    const wiring = flockLandingsConnectors(db);
    await checkAllFlockLandings(
      db,
      wiring.githubConnectorForWorkspace,
      async (_db, organizationId) => ({
        gmail: await wiring.gmailConnectorForWorkspace(organizationId),
        ...(wiring.delivery.slack ? { slack: wiring.delivery.slack } : {}),
      }),
    );
  } catch (error) {
    console.error('intake kick: the flock landing check failed.', error);
  }
}
