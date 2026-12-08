import type { ReactNode } from 'react';
import './menu.css';

export interface MenuProps {
  /** Optional uppercase mono label above the items, as in the snooze menu. */
  title?: string;
  /** Accessible name for the menu. */
  label?: string;
  children: ReactNode;
}

export function Menu({ title, label, children }: MenuProps) {
  return (
    <div role="menu" aria-label={label} className="pg-menu">
      {title ? <div className="pg-menu-title">{title}</div> : null}
      {children}
    </div>
  );
}

export interface MenuItemProps {
  current?: boolean;
  href?: string;
  onClick?: () => void;
  children: ReactNode;
}

export function MenuItem({ current, href, onClick, children }: MenuItemProps) {
  if (href) {
    return (
      <a role="menuitem" href={href} aria-current={current ? 'page' : undefined} className="pg-menu-item">
        {children}
      </a>
    );
  }
  return (
    <button
      type="button"
      role="menuitem"
      aria-current={current ? 'page' : undefined}
      className="pg-menu-item"
      onClick={onClick}
    >
      {children}
    </button>
  );
}

/** The account menu's label block: the person's name over their workspace. */
export function MenuLabel({ children }: { children: ReactNode }) {
  return <div className="pg-menu-label">{children}</div>;
}

/** The second line of a menu label, e.g. the workspace name. */
export function MenuSublabel({ children }: { children: ReactNode }) {
  return <small className="pg-menu-sublabel">{children}</small>;
}
