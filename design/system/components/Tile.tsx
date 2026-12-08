import type { ReactNode } from 'react';
import './tile.css';

export interface TileProps {
  /** What the tile is, e.g. "Gmail". */
  name: string;
  /** A quiet second line under the name, e.g. "Charges and plans". */
  line?: ReactNode;
  /** The icon element; give it the .pg-tile-icon class and a size modifier. */
  icon: ReactNode;
}

/** One connected thing or one choice: icon beside its name. */
export function Tile({ name, line, icon }: TileProps) {
  return (
    <div className="pg-tile">
      {icon}
      <div>
        <span className="pg-tile-name">{name}</span>
        {line ? <span className="pg-tile-line">{line}</span> : null}
      </div>
    </div>
  );
}
