import './brand.css';

export type BrandSurface = 'on-ink' | 'on-paper';

/** The pigeon mark, as drawn in every prototype shell. */
export function PigeonMark({ onInk }: { onInk: boolean }) {
  const body = onInk ? 'var(--ground)' : 'var(--ink)';
  return (
    <svg aria-hidden="true" viewBox="0 0 40 40" width="28" height="28" xmlns="http://www.w3.org/2000/svg">
      <circle cx="18" cy="20" r="14" fill={body} />
      <path d="M30 16 L39 20 L30 24 Z" fill={body} />
      <circle cx="21" cy="17" r="4.5" fill="var(--orange)" />
      <circle cx="21" cy="17" r="2" fill="var(--ink)" />
    </svg>
  );
}

export interface BrandProps {
  /** on-ink = inside the dark sidebar; on-paper = on the public site. */
  surface?: BrandSurface;
  href?: string;
}

export function Brand({ surface = 'on-ink', href = '/inbox/all' }: BrandProps) {
  const onPaper = surface === 'on-paper';
  return (
    <a className={`pg-brand${onPaper ? ' pg-brand--paper' : ''}`} href={href}>
      <PigeonMark onInk={!onPaper} />
      <span className={`pg-wordmark${onPaper ? ' pg-wordmark--site' : ''}`}>pigeon</span>
    </a>
  );
}
