/**
 * Ami, the Pigeon mascot — the library's illustration art.
 *
 * Two variants, each cut from a prototype:
 * - "perched" is the rail bird (first-run.html .pg-rail-art, shipped as
 *   assets/ami-mascot.svg). Its fills are the illustration's own colors,
 *   not UI tokens, and stay as the prototype drew them.
 * - "badge" is the Ami-page header bird from the tune prototype. Its head
 *   circle's fill, var(--gray), is defined nowhere in the prototype's
 *   tokens and renders black there and here — recorded drift
 *   (DESIGN-SYSTEM.md, "Drift"), preserved on purpose.
 */
export type MascotVariant = 'perched' | 'badge';

export interface MascotProps {
  variant?: MascotVariant;
  /** Perched only: rendered size. The rail draws 200×167. */
  width?: number;
  height?: number;
  /** Badge only: a class for the caller's sizing rule (the Ami page uses .ami-bird). */
  className?: string;
}

export function Mascot({ variant = 'perched', width = 200, height = 167, className }: MascotProps) {
  if (variant === 'badge') {
    return (
      <svg aria-hidden="true" viewBox="0 0 80 80" className={className}>
        <circle cx="40" cy="40" r="40" fill="var(--violet-tint)" />
        <path d="M18 62 C18 40 26 22 44 20 C60 22 64 40 58 62 Z" fill="var(--violet)" />
        <path d="M22 62 C32 54 50 54 58 62 Z" fill="var(--green)" />
        <circle cx="44" cy="30" r="15" fill="var(--gray)" />
        <path d="M57 27 L72 33 L57 37 Z" fill="var(--ink)" />
        <circle cx="48" cy="28" r="5" fill="var(--orange)" />
        <circle cx="48" cy="28" r="2.2" fill="var(--ink)" />
      </svg>
    );
  }
  return (
    <svg
      role="img"
      aria-label="Ami, the Pigeon mascot"
      viewBox="0 0 240 200"
      width={width}
      height={height}
      xmlns="http://www.w3.org/2000/svg"
    >
      <path d="M38 118 L4 136 L12 150 L54 140 Z" fill="#3A3F4B" />
      <path
        d="M40 120 C40 84 78 66 118 70 C150 73 176 92 176 120 C176 150 146 166 108 166 C70 166 40 150 40 120 Z"
        fill="#9AA3B2"
      />
      <path d="M56 114 C74 92 112 88 142 100 C134 130 104 148 60 140 Z" fill="#C9CFD9" />
      <path
        d="M82 140 L100 106"
        stroke="#3A3F4B"
        strokeWidth="7"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M104 136 L120 104"
        stroke="#3A3F4B"
        strokeWidth="7"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M138 86 C144 62 154 46 172 40 C192 44 198 68 190 90 C178 106 156 106 138 86 Z"
        fill="#5B3FD9"
      />
      <path d="M146 92 C158 100 176 99 188 88 C186 102 170 112 154 106 Z" fill="#0B7A66" />
      <circle cx="178" cy="44" r="24" fill="#7C8696" />
      <path d="M199 39 L224 48 L199 55 Z" fill="#2B2F38" />
      <circle cx="200" cy="42" r="5" fill="#F2F3EF" />
      <circle cx="184" cy="40" r="7" fill="#F28C28" />
      <circle cx="184" cy="40" r="3.2" fill="#15171C" />
      <path
        d="M100 164 L100 188 M100 188 L88 194 M100 188 L112 194 M126 162 L126 188 M126 188 L114 194 M126 188 L138 194"
        stroke="#E0566F"
        strokeWidth="5"
        strokeLinecap="round"
        fill="none"
      />
      <rect
        x="120"
        y="170"
        width="12"
        height="10"
        rx="2"
        fill="#F2F3EF"
        stroke="#15171C"
        strokeWidth="1.5"
      />
    </svg>
  );
}
