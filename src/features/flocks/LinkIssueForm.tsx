'use client';

import { useState } from 'react';

import { Button } from '@design/components/Button';
import { Field } from '@design/components/Field';
import { EMPTY_REPO_COPY, LINK_AN_ISSUE_LABEL, UNKNOWN_ISSUE_COPY } from '../../core/flocks/copy';
import type { ActionResult } from '@/core/shared/action-result';

/**
 * The linked issue card's form (K-6): a repo and a number, validated
 * against GitHub before the link is stored. A number GitHub does not
 * know shows the prototype's refusal, not a silent nothing.
 */
export function LinkIssueForm({
  flockId,
  defaultRepo,
  link,
}: {
  flockId: string;
  /**
   * The repo the form opens with: the flock's linked repo, the emulated
   * demo repo, or empty with honest guidance when no repository is actually
   * connected and readable (GH-1, todo_OYwI6hF9) — never a fabricated
   * default.
   */
  defaultRepo: string;
  link: (
    flockId: string,
    repo: string,
    issueNumber: number,
  ) => Promise<ActionResult<{ repo: string; issueNumber: number; issueStatus: string }>>;
}) {
  const [repo, setRepo] = useState(defaultRepo);
  const [number, setNumber] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!repo.trim()) {
      setError(EMPTY_REPO_COPY);
      return;
    }
    const parsed = Number.parseInt(number.replace('#', '').trim(), 10);
    if (!Number.isInteger(parsed) || parsed <= 0) {
      setError(UNKNOWN_ISSUE_COPY);
      return;
    }
    setBusy(true);
    setError(null);
    const result = await link(flockId, repo.trim(), parsed);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    // The page re-renders with the linked issue and its progress.
    setNumber('');
  }

  return (
    <div className="fl-stack">
      <Field
        label="Repository"
        id={`fl-repo-${flockId}`}
        hint={defaultRepo ? undefined : 'A repository the workspace’s GitHub connection can read.'}
      >
        <input
          className="pg-input"
          id={`fl-repo-${flockId}`}
          value={repo}
          onChange={(event) => setRepo(event.target.value)}
          placeholder={defaultRepo ? undefined : 'owner/repo'}
          autoComplete="off"
        />
      </Field>
      <Field
        label="Issue number"
        id={`fl-number-${flockId}`}
        state={error ? 'error' : 'default'}
        error={error ?? undefined}
        hint="Like #212. GitHub checks it before the link is kept."
      >
        <input
          className="pg-input"
          id={`fl-number-${flockId}`}
          value={number}
          onChange={(event) => setNumber(event.target.value)}
          inputMode="numeric"
          autoComplete="off"
        />
      </Field>
      <Button tone="secondary" disabled={busy} onClick={submit}>
        {busy ? 'Checking GitHub…' : LINK_AN_ISSUE_LABEL}
      </Button>
    </div>
  );
}
