import type { ReactNode } from 'react';
import './setting-row.css';

export interface SettingRowProps {
  /** The setting's name, e.g. the pigeonhole "Bug". */
  label: string;
  /** Accessible name for the control group, e.g. "Autonomy for Bug". */
  groupLabel: string;
  /** The row's control or controls, from the Switch, Select or Button components. */
  children: ReactNode;
}

/**
 * One labelled setting with its control, on Ami and settings pages.
 * Cut from design/prototypes/tune.html (#ami autonomy rows).
 */
export function SettingRow({ label, groupLabel, children }: SettingRowProps) {
  return (
    <div className="pg-setting-row">
      <span className="pg-setting-row-label">{label}</span>
      <fieldset aria-label={groupLabel} className="pg-setting-row-control">
        {children}
      </fieldset>
    </div>
  );
}
