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

export function FindController({ variant }: { variant: 'panel' | 'sheet' }) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<FindResponse | null>(null);

  const trimmed = query.trim();

  useEffect(() => {
    if (trimmed === '') {
      setResults(null);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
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
        });
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed]);

  const onSearch = (value: string) => {
    if (value === '') {
      setQuery('');
      setResults(null);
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
          }
        }}
      >
        <SideFind onSearch={onSearch} />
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
        trigger={() => <SideFind onSearch={onSearch} />}
      >
        {resultLinks}
      </MenuPopover>
    </div>
  );
}
