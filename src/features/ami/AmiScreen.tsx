import { Card } from '@design/components/Card';
import { Mascot } from '@design/components/Mascot';
import { SlotLink } from '@design/components/slot-link';
import { Stat } from '@design/components/Stat';
import type { ActionResult } from '@/core/shared/action-result';
import { runtimeTimeZone } from '@/core/shared/dates';
import { AmiAutonomyCard } from './AmiAutonomyCard';
import { AmiHeaderActions } from './AmiHeaderActions';
import { AmiHouseRules } from './AmiHouseRules';
import { AmiActivityFeed } from './AmiActivityFeed';
import { onDutyLine } from './view';
import type { AmiActivityPage, AmiActivityView } from './view';
import './ami.css';

interface AmiStatsView {
  answeredAlone: number;
  drafted: number;
  handedOff: number;
  firstReply: string;
  /**
   * Day one (woc_empty2): no conversation has ever existed, so the stats
   * row of zeros draws the ready card instead — the numbers would all be
   * zero and read as broken.
   */
  firstDay: boolean;
}

interface AmiAutonomyView {
  id: string;
  name: string;
  /** The hole's immutable slug — the reserved kind's identity (A-11). */
  nameKey: string;
  level: string;
}

interface AmiConnectorView {
  id: string;
  name: string;
  detail: string;
}

interface AmiRuleView {
  id: string;
  text: string;
}

export interface AmiScreenProps {
  /**
   * The workspace's display zone (TZ-1, the inbox pages' viewer-header
   * plumbing): every clock the screen draws — the log rows' times arrive
   * pre-mapped in it, and the header's on-duty and paused-at clocks read
   * it here — renders in it, never the server's runtime zone.
   */
  timeZone: string;
  paused: boolean;
  /** The person the paused header names (W-43); Ami's own pause never shows. */
  pausedBy: string;
  pausedAt: Date | null;
  /**
   * The moment Ami was released (the org's setupFinishedAt): the on-duty
   * line's clock and day word derive from it in the workspace's zone
   * (TZ-1), instead of the prototype's hardcoded "6:00 AM this morning".
   * Null before setup releases Ami — the line then claims no clock.
   */
  onDutySince: Date | null;
  stats: AmiStatsView;
  activity: AmiActivityView[];
  /** Cursor to the next older log page; null when the first page is the log's end. */
  activityCursor: string | null;
  /** The Show older server action (todo_FcBLXcfK), passed down like the other actions. */
  loadOlderActivity: (cursor: string) => Promise<ActionResult<AmiActivityPage>>;
  autonomy: AmiAutonomyView[];
  connectors: AmiConnectorView[];
  rules: AmiRuleView[];
  /** The app edge's server actions, passed down so features import no app code. */
  onPause: () => Promise<ActionResult<null>>;
  onResume: () => Promise<ActionResult<null>>;
  setAutonomy: (pigeonholeId: string, level: string) => Promise<ActionResult<null>>;
  addRule: (text: string) => Promise<ActionResult<null>>;
  removeRule: (ruleId: string) => Promise<ActionResult<null>>;
}

/** The connector kind's display name, as the prototypes capitalize it. */
function connectorName(kind: string): string {
  if (kind === 'chat_widget') return 'Chat widget';
  return kind.charAt(0).toUpperCase() + kind.slice(1);
}

/**
 * The Ami screen (T6, W-41..W-44): the tune prototype's /ami, drawn from
 * the workspace's own rows. A server component (OD10-09): its interactive
 * parts — the header's pause/resume, the autonomy pills, the house rules
 * with their Undo toast — are the client leaves it composes. Pause and
 * resume flip the header and every screen's status line; the autonomy
 * pills and house rules write through the domain layer, so the activity
 * log records each change (W-42).
 */
export function AmiScreen({
  timeZone,
  paused,
  pausedBy,
  pausedAt,
  onDutySince,
  stats,
  activity,
  activityCursor,
  loadOlderActivity,
  autonomy,
  connectors,
  rules,
  onPause,
  onResume,
  setAutonomy,
  addRule,
  removeRule,
}: AmiScreenProps) {
  return (
    <div className="ami">
      <header className="ami-head">
        <div className="ami-head-id">
          <Mascot variant="badge" className="ami-bird" />
          <div className="ami-head-words">
            <h1 className="pg-t-page">Ami</h1>
            {paused ? (
              <span className="ami-head-sub">
                Paused by {pausedBy}
                {pausedAt ? ` at ${activityClock(pausedAt, timeZone)}` : ''}. Messages are still
                sorted, and nothing is drafted or sent.
              </span>
            ) : (
              <span className="ami-head-sub">
                {onDutySince
                  ? onDutyLine(onDutySince, new Date(), timeZone)
                  : 'Your agent. On duty now, and not complaining.'}
              </span>
            )}
          </div>
        </div>
        <AmiHeaderActions paused={paused} onPause={onPause} onResume={onResume} />
      </header>

      <div className="ami-stats">
        {stats.firstDay ? (
          <p className="ami-ready" role="status">
            <b>Ami is ready</b>
            <span>When the first message lands, Ami sorts it and today's numbers begin.</span>
          </p>
        ) : (
          <>
            <Stat tone="on-ink" value={stats.answeredAlone} label="answered alone today" />
            <Stat value={stats.drafted} label="drafted for a person to approve" />
            <Stat value={stats.handedOff} label="handed to a human, with notes" />
            <Stat value={stats.firstReply} label="typical time to first reply" />
          </>
        )}
      </div>

      <div className="ami-columns">
        <AmiActivityFeed
          initialRows={activity}
          initialCursor={activityCursor}
          loadOlder={loadOlderActivity}
        />

        <div className="ami-side">
          <div className="ami-autonomy">
            <AmiAutonomyCard autonomy={autonomy} setAutonomy={setAutonomy} />
          </div>

          <div className="ami-connectors">
            <Card>
              <h2>What Ami can read and do</h2>
              {connectors.map((connector) => (
                <div key={connector.id} className="ami-connector-row">
                  <span className="ami-connector-name">{connectorName(connector.name)}</span>
                  <span className="ami-connector-detail">{connector.detail}</span>
                </div>
              ))}
              <SlotLink className="pg-btn pg-btn--secondary pg-btn--sm" href="/connectors">
                Manage connectors
              </SlotLink>
            </Card>
          </div>
        </div>
      </div>

      <AmiHouseRules rules={rules} addRule={addRule} removeRule={removeRule} />
    </div>
  );
}

/** The prototype's clock time for the paused header (`10:50 AM`), read in
 * the workspace's zone (TZ-1) like the activity log's clocks. */
function activityClock(at: Date, timeZone: string = runtimeTimeZone()): string {
  return new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone,
  }).format(at);
}
