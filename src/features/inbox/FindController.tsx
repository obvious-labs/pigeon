'use client';

/**
 * Find (W-19): results appear as you type, inside this workspace only —
 * the API route scopes every query to the signed-in person's workspace.
 * Enter jumps to the top conversation match; Escape clears through the
 * SideFind pattern's own handler. On the phone the same component feeds
 * the shell's Find sheet (variant="sheet").
 *
 * The results panel is the library MenuPopover (woc_dsMenu1) in its
 * controlled mode: the popover owns Escape, outside-click close and focus
 * return; the query owns `open` (results or not). The panel is a labeled
 * region of links, not a menu — the prototypes draw it role="region"
 * (answer.html #inbox-find) — so the popover keeps focus in the field and
 * leaves positioning to the pattern's own fixed CSS (anchored={false}).
 */
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { MenuPopover } from '@design/components/Menu';
import { SideFind } from '@design/patterns/app-shell/side-find/SideFind';
import { NO_MATCHES } from '@/core/find/find';

interface FindHit {
  href: string;
  subject: string;
  name: string;
}

interface FindHoleHit {
  href: string;
  name: string;
}

interface FindResponse {
  conversations: FindHit[];
  pigeonholes: FindHoleHit[];
}

const LAST_QUERY_KEY = 'pg-find-last-query';

/**
 * The last executed query, scoped to this browser session (#355): the sheet
 * unmounts on close, so the field's useState forgets it. sessionStorage —
 * not localStorage — keeps the memory inside one tab session, and nothing
 * ever leaves the device. Storage can refuse (private mode, quota); the
 * feature is a convenience, so a refusal just means remembering nothing.
 */
function readLastQuery(): string {
  try {
    return sessionStorage.getItem(LAST_QUERY_KEY) ?? '';
  } catch {
    return '';
  }
}

function rememberLastQuery(query: string): void {
  try {
    if (query === '') {
      sessionStorage.removeItem(LAST_QUERY_KEY);
    } else {
      sessionStorage.setItem(LAST_QUERY_KEY, query);
    }
  } catch {
    // Best-effort cache only; see readLastQuery.
  }
}

export function FindController({ variant }: { variant: 'panel' | 'sheet' }) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  // Read once per mount, lazily. The sheet can read eagerly: PhoneFrame
  // renders it only after a post-hydration click, so it never takes part in
  // SSR or hydration and the seeded defaultValue is client-only. The panel
  // is server-rendered, so it must start '' — a storage read there would
  // make the hydrated markup disagree with the server HTML. The panel never
  // unmounts anyway, so it keeps today's behavior. SideFind's field is
  // uncontrolled — defaultValue seeds it without feeding `query`, so a
  // restored text never auto-runs a search or opens the results panel.
  const [initialQuery] = useState(() => (variant === 'sheet' ? readLastQuery() : ''));
  const [results, setResults] = useState<FindResponse | null>(null);

  const trimmed = query.trim();

  useEffect(() => {
    if (trimmed === '') {
      setResults(null);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      // The debounce has settled, so this is an executed query (#355): it is
      // what a reopened sheet should restore, not every keystroke along the
      // way. The failure path clears it below alongside the field.
      rememberLastQuery(trimmed);
      fetch(`/api/inbox/find?q=${encodeURIComponent(trimmed)}`, { signal: controller.signal })
        .then((res) => {
          if (!res.ok) {
            throw new Error(`find request failed with ${res.status}`);
          }
          return res.json() as Promise<FindResponse>;
        })
        .then((data) => setResults(data))
        .catch((error: unknown) => {
          if (error instanceof DOMException && error.name === 'AbortError') {
            return;
          }
          // A failed lookup closes the panel rather than pretending
          // nothing matched; the error stays visible in the console.
          console.error('find request failed', error);
          setResults(null);
          setQuery('');
          rememberLastQuery('');
        });
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed]);

  const onSearch = (value: string) => {
    if (value === '') {
      // An explicit clear (Escape or the ✕ in a search field) forgets the
      // query too (#355): a reopened sheet must show an empty field.
      setQuery('');
      setResults(null);
      rememberLastQuery('');
      return;
    }
    const first = results?.conversations[0]?.href;
    if (first) {
      router.push(first);
    }
  };

  const showPanel = variant === 'panel' && results !== null;
  const matched = (results?.conversations.length ?? 0) + (results?.pigeonholes.length ?? 0) > 0;

  const resultLinks = matched ? (
    <>
      {results?.pigeonholes.map((hole) => (
        // An explicit name for each result (CK-11): a screen reader must
        // never hear a bare "link" — the label carries the visible words.
        <Link
          key={hole.href}
          className="pg-menu-item pg-find-result"
          href={hole.href}
          aria-label={`${hole.name}, Pigeonhole`}
        >
          <span>{hole.name}</span>
          <span className="pg-find-detail">Pigeonhole</span>
        </Link>
      ))}
      {results?.conversations.map((hit) => (
        <Link
          key={hit.href}
          className="pg-menu-item pg-find-result"
          href={hit.href}
          aria-label={`${hit.subject}, ${hit.name}`}
        >
          <span>{hit.subject}</span>
          <span className="pg-find-detail">{hit.name}</span>
        </Link>
      ))}
    </>
  ) : (
    <div className="pg-find-empty">
      <b>{NO_MATCHES}</b>
      <span>Try different words.</span>
    </div>
  );

  if (variant === 'sheet') {
    // The phone sheet keeps its own layout (the shell's Find dialog holds
    // the results inline); the popover's controlled close paths still
    // apply through the panel variant alone.
    return (
      <div
        className="pg-side-find-wrap"
        onInputCapture={(event) => {
          if (event.target instanceof HTMLInputElement) {
            setQuery(event.target.value);
            // Backspace or the field's ✕ can empty the field without any
            // onSearch call (only Enter/Escape reach it), so an emptied
            // input forgets the query too (#355).
            if (event.target.value === '') {
              rememberLastQuery('');
            }
          }
        }}
      >
        <SideFind defaultValue={initialQuery} onSearch={onSearch} />
        {results !== null ? resultLinks : null}
      </div>
    );
  }

  return (
    <div
      className="pg-side-find-wrap"
      onInputCapture={(event) => {
        if (event.target instanceof HTMLInputElement) {
          setQuery(event.target.value);
          // Backspace or the field's ✕ can empty the field without any
          // onSearch call (only Enter/Escape reach it), so an emptied
          // input forgets the query too (#355).
          if (event.target.value === '') {
            rememberLastQuery('');
          }
        }
      }}
    >
      <MenuPopover
        open={showPanel}
        onOpenChange={(next) => {
          if (!next) {
            setResults(null);
            setQuery('');
          }
        }}
        contentRole="region"
        label="Matches"
        anchored={false}
        contentClassName="pg-side-find-panel"
        // The field is not a menu trigger (the prototype draws no
        // aria-expanded or haspopup on it) and typing owns `open`, so the
        // handed-down trigger props are deliberately unused here.
        trigger={() => <SideFind defaultValue={initialQuery} onSearch={onSearch} />}
      >
        {resultLinks}
      </MenuPopover>
    </div>
  );
}
