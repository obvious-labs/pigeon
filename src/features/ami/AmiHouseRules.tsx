'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';

import { Button } from '@design/components/Button';
import { Card } from '@design/components/Card';
import { Field } from '@design/components/Field';
import { Notice } from '@design/components/Notice';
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

/**
 * The house-rules card: the interactive leaf of the Ami screen's
 * bottom band. Rules add and remove through the domain layer, and the
 * remove holds an Undo toast with its five-second count (W-44).
 */
export function AmiHouseRules({
  rules,
  addRule,
  removeRule,
}: {
  rules: { id: string; text: string }[];
  addRule: (text: string) => Promise<ActionResult<null>>;
  removeRule: (ruleId: string) => Promise<ActionResult<null>>;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [ruleFormOpen, setRuleFormOpen] = useState(false);
  const [ruleText, setRuleText] = useState('');
  const [ruleError, setRuleError] = useState<string | null>(null);
  // CK-10: the note derives from the list (showRuleAddedNote), not a
  // boolean — a removal shrinks the list and the note goes with it.
  const [ruleAddedAt, setRuleAddedAt] = useState<number | null>(null);
  // The gate's refusal (B2): a member's remove or undo-add draws the
  // designed words in the card — nothing crashes, nothing vanishes.
  const [removeRefusal, setRemoveRefusal] = useState<string | null>(null);
  // The removed rule held for Undo (W-44): text plus the seconds left.
  const [removed, setRemoved] = useState<{ text: string; seconds: number } | null>(null);
  const undoTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    return () => {
      if (undoTimer.current) clearInterval(undoTimer.current);
    };
  }, []);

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
    // CK-10: snapshot the list length before the refresh delivers the new
    // rule — the note shows only while the list still holds exactly the
    // one added rule beyond that snapshot.
    setRuleAddedAt(rules.length);
    router.refresh();
  };

  const remove = (rule: { id: string; text: string }) => {
    startTransition(async () => {
      setRemoveRefusal(null);
      const result = await removeRule(rule.id);
      if (!result.ok) {
        setRemoveRefusal(result.error);
        return;
      }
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
      setRemoveRefusal(null);
      const result = await addRule(text);
      if (!result.ok) {
        setRemoveRefusal(result.error);
        return;
      }
      router.refresh();
      // CK-10: an undo re-adds the rule, so the snapshot refreshes with it
      // and the note reads true again.
      setRuleAddedAt(rules.length);
    });
  };

  return (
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
        {removeRefusal ? <Notice tone="failure">{removeRefusal}</Notice> : null}
      </Card>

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
