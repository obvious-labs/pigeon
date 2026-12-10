'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

import { Button } from '@design/components/Button';
import { Card } from '@design/components/Card';
import { Chip, type ChipTone } from '@design/components/Chip';
import { Field } from '@design/components/Field';
import { Stat } from '@design/components/Stat';
import { Switch } from '@design/components/Switch';
import { Toast } from '@design/components/Toast';
import {
  RuleEmptyError,
  RuleNotOneSentenceError,
  RuleTooLongError,
  RULE_MAX_LENGTH,
  ruleHasSecondSentence,
} from '@/core/ami/settings';
import type { ActionResult } from '@/core/shared/action-result';
import { showRuleAddedNote } from './view';
import './ami.css';

/**
 * The rule-refusal words the prototype draws (W-44), one per refusal: the
 * domain classes' own messages, imported so the field error is the same
 * words whichever side caught it — the form pre-checks for instant
 * feedback, the server stays the source of truth.
 */
const RULE_REFUSALS = {
  empty: new RuleEmptyError().message,
  notOneSentence: new RuleNotOneSentenceError().message,
  tooLong: new RuleTooLongError().message,
} as const;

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

export interface AmiRuleView {
  id: string;
  text: string;
}

interface AmiScreenProps {
  paused: boolean;
  /** The person the paused header names (W-43); Ami's own pause never shows. */
  pausedBy: string;
  pausedAt: Date | null;
  stats: AmiStatsView;
  /** Ami's own rows — the "What Ami did this morning" section. */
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

const AUTONOMY_PILLS = ['Draft', 'Ask first', 'Send'] as const;
const LEVEL_FOR_PILL = ['draft_only', 'ask_first', 'send'] as const;

/** The connector kind's display name, as the prototypes capitalize it. */
function connectorName(kind: string): string {
  if (kind === 'chat_widget') return 'Chat widget';
  return kind.charAt(0).toUpperCase() + kind.slice(1);
}

/**
 * The Ami screen (T6, W-41..W-44): the tune prototype's /ami, drawn from
 * the workspace's own rows. Pause and resume flip the header and every
 * screen's status line; the autonomy pills and house rules write through
 * the domain layer, so the activity log records each change (W-42).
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
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [ruleFormOpen, setRuleFormOpen] = useState(false);
  const [ruleText, setRuleText] = useState('');
  const [ruleError, setRuleError] = useState<string | null>(null);
  const [ruleAddedAt, setRuleAddedAt] = useState<number | null>(null);
  // The removed rule held for Undo (W-44): text plus the seconds left.
  const [removed, setRemoved] = useState<{ text: string; seconds: number } | null>(null);
  const undoTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    return () => {
      if (undoTimer.current) clearInterval(undoTimer.current);
    };
  }, []);

  const pauseOrResume = () => {
    startTransition(async () => {
      if (paused) {
        await onResume();
      } else {
        await onPause();
      }
      router.refresh();
    });
  };

  const changeAutonomy = (pigeonholeId: string, level: string) => {
    startTransition(async () => {
      await setAutonomy(pigeonholeId, level);
      router.refresh();
    });
  };

  const startUndoCountdown = (text: string) => {
    if (undoTimer.current) clearInterval(undoTimer.current);
    setRemoved({ text, seconds: 5 });
    undoTimer.current = setInterval(() => {
      setRemoved((current) => {
        if (!current) return current;
        if (current.seconds <= 1) {
          if (undoTimer.current) clearInterval(undoTimer.current);
          return null;
        }
        return { ...current, seconds: current.seconds - 1 };
      });
    }, 1000);
  };

  const submitRule = async () => {
    const text = ruleText.trim();
    // Every refusal has its own words (W-44's checker findings: an empty
    // submit and a two-sentence rule drew nothing at all). The pre-checks
    // answer instantly; the action re-refuses with the same words.
    if (text.length === 0) {
      setRuleError(RULE_REFUSALS.empty);
      return;
    }
    if (ruleHasSecondSentence(text)) {
      setRuleError(RULE_REFUSALS.notOneSentence);
      return;
    }
    if (text.length > RULE_MAX_LENGTH) {
      setRuleError(RULE_REFUSALS.tooLong);
      return;
    }
    const result = await addRule(text);
    if (!result.ok) {
      setRuleError(result.error);
      return;
    }
    setRuleText('');
    setRuleError(null);
    // CK-10: the note derives from the list, so it can never outlive the
    // act it described — a removal shrinks the list and the note goes.
    setRuleAddedAt(rules.length);
    router.refresh();
  };

  const remove = (rule: AmiRuleView) => {
    startTransition(async () => {
      await removeRule(rule.id);
      // CK-10: no imperative clearing — the note derives from the list
      // (showRuleAddedNote), so the removal itself retires it.
      router.refresh();
      startUndoCountdown(rule.text);
    });
  };

  const undoRemove = () => {
    const text = removed?.text;
    if (undoTimer.current) clearInterval(undoTimer.current);
    setRemoved(null);
    if (!text) return;
    startTransition(async () => {
      await addRule(text);
      // CK-10: an undo re-adds the rule, so the snapshot refreshes with it
      // and the note reads true again.
      setRuleAddedAt(rules.length);
      router.refresh();
    });
  };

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
        <div className="ami-header-actions">
          {paused ? (
            <div className="ami-pause-row">
              <Switch checked={false} aria-label="Ami on duty" onToggle={pauseOrResume} />
              <span className="ami-pause-word">Ami is paused</span>
              <Button onClick={pauseOrResume} disabled={pending}>
                Resume Ami
              </Button>
            </div>
          ) : (
            <Button
              tone="secondary"
              className="ami-header-button"
              onClick={pauseOrResume}
              disabled={pending}
            >
              Pause Ami
            </Button>
          )}
        </div>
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
            <Card surface="strong">
              <h2>Autonomy, by pigeonhole</h2>
              {autonomy.map((hole) => {
                const active = LEVEL_FOR_PILL.indexOf(
                  (hole.level as (typeof LEVEL_FOR_PILL)[number]) ?? 'draft_only',
                );
                return (
                  <div key={hole.id} className="ami-autonomy-row">
                    <span className="ami-autonomy-name">{hole.name}</span>
                    <fieldset
                      aria-label={`Autonomy for ${hole.name}`}
                      className="ami-autonomy-pills"
                    >
                      {AUTONOMY_PILLS.map((pill, index) => (
                        <Button
                          key={pill}
                          size="sm"
                          tone={index === active ? 'primary' : 'secondary'}
                          pressed={index === active}
                          onClick={() =>
                            changeAutonomy(hole.id, LEVEL_FOR_PILL[index] ?? 'draft_only')
                          }
                          disabled={pending}
                        >
                          {pill}
                        </Button>
                      ))}
                    </fieldset>
                  </div>
                );
              })}
            </Card>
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
              <a className="pg-btn pg-btn--secondary pg-btn--sm" href="/connectors">
                Manage connectors
              </a>
            </Card>
          </div>
        </div>
      </div>

      <div className="ami-rules">
        <Card surface="wash">
          <h2>House rules</h2>
          {rules.length > 0 ? (
            <ul className="ami-rule-list">
              {rules.map((rule) => (
                <li key={rule.id}>
                  {rule.text}
                  <Button
                    tone="quiet"
                    size="sm"
                    aria-label={`Remove rule: ${rule.text}`}
                    className="ami-rule-remove"
                    onClick={() => remove(rule)}
                    disabled={pending}
                  >
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="ami-rule-empty">No rules yet. Ami follows the ones you add here.</p>
          )}
          {ruleFormOpen ? (
            <form
              className="ami-rule-form"
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                void submitRule();
              }}
            >
              <Field
                label="New rule"
                id="ami-rule-new"
                size="sm"
                state={ruleError ? 'error' : 'default'}
                error={ruleError ?? undefined}
                hint={
                  <>
                    One sentence, up to 200 characters.{' '}
                    <span className="pg-t-data">
                      {ruleText.length} of {RULE_MAX_LENGTH}
                    </span>
                  </>
                }
              >
                <input
                  id="ami-rule-new"
                  className="pg-input"
                  placeholder="Never offer a discount."
                  value={ruleText}
                  aria-invalid={ruleError ? true : undefined}
                  onChange={(event) => {
                    setRuleText(event.target.value);
                    setRuleError(null);
                    // Typing retires the note; the list derivation keeps it
                    // honest for every other path (CK-10).
                    setRuleAddedAt(null);
                  }}
                />
              </Field>
              {/* type submit: the pointer click submits the form, exactly
                  what Enter already did (W-44's checker finding). */}
              <Button tone="secondary" size="sm" type="submit" disabled={pending}>
                Add rule
              </Button>
            </form>
          ) : (
            <div className="ami-rule-add">
              <Button tone="secondary" size="sm" onClick={() => setRuleFormOpen(true)}>
                Add a rule in plain words
              </Button>
            </div>
          )}
          {showRuleAddedNote(ruleAddedAt, rules.length) && !ruleError ? (
            <p className="pg-t-meta ami-rule-status" role="status">
              Rule added. Ami follows it from the next message on.
            </p>
          ) : null}
        </Card>
      </div>

      {removed ? (
        <Toast
          line={removed.text}
          action={
            <Button tone="quiet" size="sm" onClick={undoRemove}>
              Undo ({removed.seconds})
            </Button>
          }
        >
          Rule removed
        </Toast>
      ) : null}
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
