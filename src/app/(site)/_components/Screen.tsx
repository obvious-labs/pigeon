'use client';

import { useEffect, useRef, type CSSProperties } from 'react';

/** The part of a screen to show, in the app's own pixels at 1280 wide. */
export interface ScreenView {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * A live product screen: the real interface, lifted from the prototypes by
 * `pnpm site:screens` and shown in an inert frame, scaled to fit. It is a
 * picture of the app, so it is announced as one image with a description,
 * and nothing inside takes focus or clicks.
 *
 * The frame's scale is the box's width over the screen's width. CSS works
 * that out on its own (see `.site-ui-frame`), but Safari 26 resolves the
 * container unit inside that division as one pixel and draws the screen
 * a few dozen pixels wide. So the box is also measured here and the scale
 * is set as a plain number, which every browser applies the same way.
 *
 * With no `view` it shows the whole screen (and the app's phone layout on a
 * phone). With a `view` it shows that part of the desktop screen, never
 * larger than life size, so one detail can illustrate a changelog entry.
 */
export function Screen({
  src,
  label,
  view,
  frameHeight = 800,
  eager = false,
  onInk = false,
  tall = false,
}: {
  src: string;
  label: string;
  view?: ScreenView;
  frameHeight?: number;
  eager?: boolean;
  onInk?: boolean;
  tall?: boolean;
}) {
  const classes = [
    'site-ui',
    onInk && 'site-ui--on-ink',
    tall && 'site-ui--tall',
    view && 'site-ui--part',
  ]
    .filter(Boolean)
    .join(' ');
  const style = view
    ? ({
        '--ui-w': view.w,
        '--ui-h': view.h,
        '--ui-x': view.x,
        '--ui-y': view.y,
        '--ui-fw': 1280,
        '--ui-fh': frameHeight,
      } as CSSProperties)
    : undefined;
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => {
      const shown = Number(getComputedStyle(el).getPropertyValue('--ui-w'));
      const width = el.clientWidth;
      if (shown > 0 && width > 0) el.style.setProperty('--ui-scale', String(width / shown));
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return (
    <div aria-label={label} className={classes} ref={box} role="img" style={style}>
      <iframe
        className="site-ui-frame"
        inert
        loading={eager ? 'eager' : 'lazy'}
        src={src}
        tabIndex={-1}
        title={label}
      />
    </div>
  );
}
