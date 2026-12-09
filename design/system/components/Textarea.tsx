import {
  useId,
  useState,
  type CSSProperties,
  type ChangeEvent,
  type TextareaHTMLAttributes,
} from 'react';
import './textarea.css';

export interface TextareaProps
  extends Pick<TextareaHTMLAttributes<HTMLTextAreaElement>, 'name' | 'placeholder' | 'disabled' | 'aria-invalid'> {
  id?: string;
  /** Controlled value; omit to let the textarea hold its own state. */
  value?: string;
  defaultValue?: string;
  /** When set, a "N of M" character count line renders under the field
   * (the prototypes' house-rules counter, tune.html). */
  maxLength?: number;
  rows?: number;
  onChange?: (event: ChangeEvent<HTMLTextAreaElement>) => void;
  /** ids of the caller's hint and error lines, announced with the field. */
  describedBy?: string;
  className?: string;
  style?: CSSProperties;
}

/**
 * The multiline field with the character counter. Presentational: state is
 * the caller's when `value` is passed, the textarea's own otherwise; the
 * count line follows whichever value is in force.
 */
export function Textarea({
  id: idProp,
  value,
  defaultValue,
  maxLength,
  rows,
  onChange,
  describedBy,
  className,
  ...rest
}: TextareaProps) {
  // useId over a required prop: the count line needs a stable id, and the
  // caller should not have to invent one for a component that labels itself.
  const autoId = useId();
  const id = idProp ?? autoId;
  const [ownValue, setOwnValue] = useState(defaultValue ?? '');
  const length = value !== undefined ? value.length : ownValue.length;
  const countId = maxLength === undefined ? undefined : `${id}-count`;
  const described = [describedBy, countId].filter(Boolean).join(' ') || undefined;

  return (
    <>
      <textarea
        id={id}
        className={className ? `pg-textarea ${className}` : 'pg-textarea'}
        value={value}
        defaultValue={value === undefined ? defaultValue : undefined}
        maxLength={maxLength}
        rows={rows}
        aria-describedby={described}
        onChange={(event) => {
          if (value === undefined) setOwnValue(event.target.value);
          onChange?.(event);
        }}
        {...rest}
      />
      {countId ? (
        <span id={countId} className="pg-textarea-count">
          {length} of {maxLength}
        </span>
      ) : null}
    </>
  );
}
