import './icon.css';

export type IconName = 'close' | 'chevron-down' | 'menu' | 'find';

export interface IconProps {
  name: IconName;
  /** Square size in px; the prototypes draw these icons at 14 and 16. */
  size?: 14 | 16;
  className?: string;
}

/**
 * The stroke glyphs the prototypes draw, with each one's stroke weight and
 * geometry exactly as the prototype SVGs carry them (answer.html phone bar
 * and dock). Icons are decorative: the control that holds one names the
 * action (the prototypes' aria-label pattern), so the svg hides itself.
 */
const GLYPHS: Record<IconName, { strokeWidth: number; rounded: boolean; path: string[]; circle?: { cx: number; cy: number; r: number } }> = {
  close: { strokeWidth: 1.75, rounded: false, path: ['M4 4l8 8', 'M12 4l-8 8'] },
  'chevron-down': { strokeWidth: 1.75, rounded: true, path: ['M4 6l4 4 4-4'] },
  menu: { strokeWidth: 1.75, rounded: false, path: ['M3 4.5h10', 'M3 8h10', 'M3 11.5h10'] },
  find: { strokeWidth: 1.5, rounded: false, path: ['M10.5 10.5 L14 14'], circle: { cx: 7, cy: 7, r: 4.5 } },
};

export function Icon({ name, size = 16, className }: IconProps) {
  const glyph = GLYPHS[name];
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={glyph.strokeWidth}
      strokeLinecap="round"
      strokeLinejoin={glyph.rounded ? 'round' : undefined}
      className={className}
    >
      {glyph.circle ? <circle cx={glyph.circle.cx} cy={glyph.circle.cy} r={glyph.circle.r} /> : null}
      {glyph.path.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
