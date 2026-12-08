import { Avatar } from './Avatar';
import './account-trigger.css';

export interface AccountTriggerProps {
  name: string;
  /** The line under the name, e.g. the person's role. */
  subtitle: string;
  initials: string;
  /** Avatar fill and text colors, from the person's hash hue. */
  fill?: string;
  ink?: string;
  expanded?: boolean;
  onClick?: () => void;
}

export function AccountTrigger({
  name,
  subtitle,
  initials,
  fill,
  ink,
  expanded = false,
  onClick,
}: AccountTriggerProps) {
  return (
    <button
      type="button"
      aria-haspopup="menu"
      aria-expanded={expanded}
      aria-label={`${name}, account menu`}
      className="pg-me pg-me-trigger"
      onClick={onClick}
    >
      <Avatar fill={fill} ink={ink}>
        {initials}
      </Avatar>
      <span className="pg-me-words">
        <b>{name}</b>
        <small>{subtitle}</small>
      </span>
      <svg className="pg-me-chevron" aria-hidden="true" viewBox="0 0 16 16" width="16" height="16">
        <path
          d="M4 10 L8 6 L12 10"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}
