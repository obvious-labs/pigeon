import { Chip, type ChipTone } from '@design/components/Chip';
import { Card } from '@design/components/Card';
import { SlotLink } from '@design/components/slot-link';
import { Stat } from '@design/components/Stat';
import type { ActionResult } from '@/core/shared/action-result';
import { AmiAutonomyCard } from './AmiAutonomyCard';
import { AmiHeaderActions } from './AmiHeaderActions';
import { AmiHouseRules } from './AmiHouseRules';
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

interface AmiActivityView {
  id: string;
  time: string;
  headline: string;
  /** The evidence line under the headline (the prototype's second line). */
  evidence: string | null;
  context: string | null;
  chip: { words: string; tone: ChipTone };
}

interface AmiAutonomyView {
  id: string;
  name: string;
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
  paused: boolean;
  /** The person the paused header names (W-43); Ami's own pause never shows. */
  pausedBy: string;
  pausedAt: Date | null;
  stats: AmiStatsView;
  activity: AmiActivityView[];
  /** Person rows (CK-4) — the "What the team did" section, empty when none. */
  teamActivity: AmiActivityView[];
  autonomy: AmiAutonomyView[];
  connectors: AmiConnectorView[];
  rules: AmiRuleView[];
  /** The app edge's server actions, passed down so features import no app code. */
  onPause: () => Promise<void>;
  onResume: () => Promise<void>;
  setAutonomy: (pigeonholeId: string, level: string) => Promise<void>;
  addRule: (text: string) => Promise<ActionResult<null>>;
  removeRule: (ruleId: string) => Promise<void>;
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
  paused,
  pausedBy,
  pausedAt,
  stats,
  activity,
  teamActivity,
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
          <AmiBird />
          <div className="ami-head-words">
            <h1 className="pg-t-page">Ami</h1>
            {paused ? (
              <span className="ami-head-sub">
                Paused by {pausedBy}
                {pausedAt ? ` at ${activityClock(pausedAt)}` : ''}. Messages are still sorted, and
                nothing is drafted or sent.
              </span>
            ) : (
              <span className="ami-head-sub">
                Your agent. On duty since 6:00 AM this morning, and not complaining.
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
        <section aria-label="What Ami did this morning" className="pg-card ami-log">
          <div className="ami-log-head">
            <h2>What Ami did this morning</h2>
            <span className="ami-log-note">Every step is logged</span>
          </div>
          {activity.length === 0 ? (
            <p className="ami-log-empty">Nothing yet. Ami logs every step here.</p>
          ) : (
            activity.map((row) => (
              <div key={row.id} className="ami-log-row">
                <span className="pg-row-time ami-log-time">{row.time}</span>
                <span className="ami-log-words">
                  <span className="ami-log-headline">{row.headline}</span>
                  {row.evidence ? (
                    <span className="ami-log-context">{row.evidence}</span>
                  ) : row.context ? (
                    <span className="ami-log-context">{row.context}</span>
                  ) : null}
                </span>
                <Chip tone={row.chip.tone}>{row.chip.words}</Chip>
              </div>
            ))
          )}
        </section>

        {teamActivity.length > 0 ? (
          <section aria-label="What the team did" className="pg-card ami-log">
            <div className="ami-log-head">
              <h2>What the team did</h2>
              <span className="ami-log-note">Every step is logged</span>
            </div>
            {teamActivity.map((row) => (
              <div key={row.id} className="ami-log-row">
                <span className="pg-row-time ami-log-time">{row.time}</span>
                <span className="ami-log-words">
                  <span className="ami-log-headline">{row.headline}</span>
                  {row.evidence ? (
                    <span className="ami-log-context">{row.evidence}</span>
                  ) : row.context ? (
                    <span className="ami-log-context">{row.context}</span>
                  ) : null}
                </span>
                <Chip tone={row.chip.tone}>{row.chip.words}</Chip>
              </div>
            ))}
          </section>
        ) : null}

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

/** The prototype's clock time for the paused header (`10:50 AM`). */
function activityClock(at: Date): string {
  return `${at.getUTCHours() % 12 || 12}:${String(at.getUTCMinutes()).padStart(2, '0')} ${
    at.getUTCHours() < 12 ? 'AM' : 'PM'
  }`;
}

/** The tune prototype's Ami bird, drawn as the header's illustration. */
function AmiBird() {
  return (
    <svg aria-hidden="true" viewBox="0 0 80 80" className="ami-bird">
      <circle cx="40" cy="40" r="40" fill="var(--violet-tint)" />
      <path d="M18 62 C18 40 26 22 44 20 C60 22 64 40 58 62 Z" fill="var(--violet)" />
      <path d="M22 62 C32 54 50 54 58 62 Z" fill="var(--green)" />
      <circle cx="44" cy="30" r="15" fill="var(--gray)" />
      <path d="M57 27 L72 33 L57 37 Z" fill="var(--ink)" />
      <circle cx="48" cy="28" r="5" fill="var(--orange)" />
      <circle cx="48" cy="28" r="2.2" fill="var(--ink)" />
    </svg>
  );
}
