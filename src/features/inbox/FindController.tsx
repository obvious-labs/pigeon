'use client';

/**
 * Find (W-19): results appear as you type, inside this workspace only —
 * the API route scopes every query to the signed-in person's workspace.
 * Enter jumps to the top conversation match; Escape clears through the
 * SideFind pattern's own handler. On the phone the same component feeds
 * the shell's Find sheet (variant="sheet").
 */
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import { SideFind } from '../../../design/system/patterns/app-shell/side-find/SideFind';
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
      {showPanel ? (
        <div className="pg-menu pg-side-find-panel" role="region" aria-label="Matches">
          {matched ? (
            <>
              {results?.pigeonholes.map((hole) => (
                <a
                  key={hole.href}
                  className="pg-menu-item pg-find-result"
                  href={hole.href}
                  onClick={() => setResults(null)}
                >
                  <span>{hole.name}</span>
                  <span className="pg-find-detail">Pigeonhole</span>
                </a>
              ))}
              {results?.conversations.map((hit) => (
                <a
                  key={hit.href}
                  className="pg-menu-item pg-find-result"
                  href={hit.href}
                  onClick={() => setResults(null)}
                >
                  <span>{hit.subject}</span>
                  <span className="pg-find-detail">{hit.name}</span>
                </a>
              ))}
            </>
          ) : (
            <div className="pg-find-empty">
              <b>{NO_MATCHES}</b>
              <span>Try different words.</span>
            </div>
          )}
        </div>
      ) : null}
      {variant === 'sheet' && results !== null ? (
        matched ? (
          <div role="region" aria-label="Matches">
            {results?.pigeonholes.map((hole) => (
              <a key={hole.href} className="pg-menu-item pg-find-result" href={hole.href}>
                <span>{hole.name}</span>
                <span className="pg-find-detail">Pigeonhole</span>
              </a>
            ))}
            {results?.conversations.map((hit) => (
              <a key={hit.href} className="pg-menu-item pg-find-result" href={hit.href}>
                <span>{hit.subject}</span>
                <span className="pg-find-detail">{hit.name}</span>
              </a>
            ))}
          </div>
        ) : (
          <div className="pg-find-empty">
            <b>{NO_MATCHES}</b>
            <span>Try different words.</span>
          </div>
        )
      ) : null}
    </div>
  );
}
