'use client';

import { useState } from 'react';

/**
 * The "Try the switches" autonomy demo, drawn from visit.html's
 * .site-autonomy-card. Marketing-page demo state only: each switch selects
 * its level and the note under it updates to that level's words from the
 * prototype. No product code, nothing persisted.
 */

const AUTONOMY_LEVELS = ['Draft only', 'Ask first', 'Send'] as const;

type AutonomyLevel = (typeof AUTONOMY_LEVELS)[number];

/** The note the prototype shows under a switch, per selected level. */
const LEVEL_NOTES: Record<AutonomyLevel, string> = {
  'Draft only': 'Ami writes a draft and waits for a person to send it.',
  'Ask first': 'Ami sends after one tap of approval.',
  Send: 'Ami replies on its own and logs what it did.',
};

const AUTONOMY_ROWS = [
  { name: 'Bug', pressed: 'Ask first' },
  { name: 'Billing', pressed: 'Draft only' },
  { name: 'How-to', pressed: 'Send' },
  { name: 'Feature request', pressed: 'Ask first' },
] as const;

type AutonomyRowName = (typeof AUTONOMY_ROWS)[number]['name'];

const INITIAL_PRESSED = Object.fromEntries(
  AUTONOMY_ROWS.map((row) => [row.name, row.pressed]),
) as Record<AutonomyRowName, AutonomyLevel>;

export function AutonomyDemo() {
  const [pressed, setPressed] = useState(INITIAL_PRESSED);

  return (
    <div className="site-autonomy-card">
      <div className="site-autonomy-head">
        <span className="site-autonomy-title">Ami&rsquo;s autonomy</span>
        <span className="site-autonomy-where">Settings / Agent</span>
      </div>
      {AUTONOMY_ROWS.map((row) => {
        const selected = pressed[row.name];
        return (
          <div className="site-autonomy-row" key={row.name}>
            <span className="site-autonomy-name">{row.name}</span>
            <div>
              <div aria-label={`Autonomy for ${row.name}`} className="pg-seg" role="group">
                {AUTONOMY_LEVELS.map((level) => {
                  const isPressed = level === selected;
                  return (
                    <button
                      aria-pressed={isPressed}
                      key={level}
                      onClick={() => setPressed({ ...pressed, [row.name]: level })}
                      tabIndex={isPressed ? 0 : -1}
                      type="button"
                    >
                      {level}
                    </button>
                  );
                })}
              </div>
              <p aria-live="polite" className="pg-t-meta">
                {LEVEL_NOTES[selected]}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
