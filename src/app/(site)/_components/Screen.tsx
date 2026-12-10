import type { CSSProperties } from 'react';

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
  return (
    <div aria-label={label} className={classes} role="img" style={style}>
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
