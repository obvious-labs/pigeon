'use client';

import { useEffect, useState } from 'react';

/**
 * The Copy button on a docs code block. The block's text is copied exactly
 * as written, so a command pasted into a terminal runs as the page shows it.
 * The label flips to "Copied" for two seconds; a polite live region says so
 * to a screen reader.
 */
export function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      // Clipboard access was refused: the text stays selectable in the block.
    }
  }

  return (
    <button aria-live="polite" className="docs-copy" onClick={copy} type="button">
      {copied ? 'Copied' : 'Copy'}
    </button>
  );
}
