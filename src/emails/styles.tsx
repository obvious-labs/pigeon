/**
 * Shared layout pieces for every Pigeon email, matching the emails
 * prototype's `em-*` classes (design/prototypes/emails.html). Email HTML
 * uses inline styles: no external CSS reaches an inbox.
 *
 * Email clients (Gmail in particular) strip flexbox, `gap` and CSS
 * shorthands like `font`, so every shared piece here is built from
 * `<table role="presentation">` markup with inline styles only. Do not
 * reintroduce flex, gap or a `font:` shorthand: the rendered-output tests
 * (`email-css.test.ts`) fail on them on purpose. The pieces keep the
 * prototype's visual spacing with margins and cell padding instead of
 * flex gaps.
 *
 * Two families, per the prototype:
 * - Card emails (Pigeon's own mail: sign-in, invite, trial ending,
 *   payment failed, receipt) render on the ground background with a
 *   bordered card and the pigeon wordmark.
 * - Plain emails (mail to a workspace's customers) render on white with
 *   no card: just the letter, an optional note, and quoted history.
 */
import type { CSSProperties } from 'react';
import * as React from 'react';

import { Text } from '@react-email/components';

// The token values from the prototypes' shared :root block, inlined because
// email clients cannot read CSS custom properties from a stylesheet.
const ink = '#15171c';
const ground = '#f2f3ef';
const surface = '#ffffff';
const line = '#d9dcd3';
const lineSoft = '#e6e8e1';
const textMeta = '#565b66';

const fontBody = 'Inter, Helvetica, Arial, sans-serif';
const fontDisplay = '"Bricolage Grotesque", sans-serif';

/**
 * Spacing between a card's children, matching the prototype's flex
 * `gap: var(--space-4)` (16px). Tables cannot gap, so Card wraps each
 * child in a spacer div carrying this margin.
 */
const CARD_SPACING = 16;

export const pageStyle: CSSProperties = {
  margin: '0 auto',
  padding: '24px',
  maxWidth: 560,
  fontFamily: fontBody,
  fontSize: '15px',
  lineHeight: '1.65',
  color: ink,
};

export const paragraphStyle: CSSProperties = {
  margin: 0,
};

export const paragraphGapStyle: CSSProperties = {
  margin: 0,
  marginTop: '16px',
};

/** The small gray print under a card's button or at a letter's foot. */
export const smallStyle: CSSProperties = {
  fontSize: '13px',
  lineHeight: '1.5',
  color: textMeta,
};

/** The bordered note above the quoted history of a plain email. */
export const noteStyle: CSSProperties = {
  marginTop: '16px',
  paddingTop: '16px',
  borderTop: `1px solid ${lineSoft}`,
  fontSize: '13px',
  lineHeight: '1.5',
  color: textMeta,
};

/**
 * One quoted message in a plain email's history. Email clients render the
 * border and indent more reliably on a table cell than on a div, so the
 * quote carries these as inline styles for the `td` that wraps it
 * (see `Quote` in customer.tsx).
 */
export const quoteCellStyle: CSSProperties = {
  paddingTop: '24px',
  paddingLeft: '12px',
  borderLeft: `2px solid ${lineSoft}`,
  fontSize: '14px',
  lineHeight: '1.6',
  color: textMeta,
};

export const quoteWhoStyle: CSSProperties = {
  margin: 0,
  fontWeight: 600,
  color: ink,
};

export const quoteWhenStyle: CSSProperties = {
  margin: 0,
  fontSize: '13px',
};

export const quoteBodyStyle: CSSProperties = {
  margin: 0,
  marginTop: '8px',
};

/**
 * The pigeon wordmark at the top of a card email, a mail-gap's space
 * above the card (the prototype's `.em-mail` flex gap).
 */
export function Wordmark() {
  return (
    <Text
      style={{
        margin: '0 0 20px',
        fontFamily: fontDisplay,
        letterSpacing: '-0.03em',
        fontSize: '22px',
        fontWeight: 800,
      }}
    >
      pigeon
    </Text>
  );
}

/** The bordered card that holds a card email's body. */
export function Card({ children }: { children: React.ReactNode }) {
  // Email clients cannot gap, so each child carries the prototype's
  // 16px flex gap as a spacer div's bottom margin (last child none:
  // the cell's 28px padding closes the card).
  const blocks = React.Children.toArray(children);
  return (
    <table
      role="presentation"
      cellPadding={0}
      cellSpacing={0}
      border={0}
      width="100%"
      style={{
        background: surface,
        border: `1px solid ${line}`,
        borderRadius: '16px',
        borderCollapse: 'separate',
      }}
    >
      <tbody>
        <tr>
          <td
            style={{
              padding: '28px',
              fontSize: '15px',
              lineHeight: '1.6',
            }}
          >
            {blocks.map((block, index) => (
              <div
                key={index}
                style={{
                  marginBottom: index < blocks.length - 1 ? CARD_SPACING : 0,
                }}
              >
                {block}
              </div>
            ))}
          </td>
        </tr>
      </tbody>
    </table>
  );
}

/** The email's title inside a card. */
export function CardTitle({ children }: { children: React.ReactNode }) {
  return (
    <Text
      style={{
        margin: 0,
        fontFamily: fontDisplay,
        letterSpacing: '-0.02em',
        fontSize: '26px',
        fontWeight: 800,
        lineHeight: '1.15',
      }}
    >
      {children}
    </Text>
  );
}

/** The pill button under a card's body (the prototype's `pg-btn pg-btn--lg`). */
export function Button({ href, children }: { href: string; children: React.ReactNode }) {
  // The anchor renders inside a table cell so the pill keeps its shape in
  // clients that ignore inline-flex; the padding lives on the anchor and
  // the height on the cell.
  return (
    <table
      role="presentation"
      cellPadding={0}
      cellSpacing={0}
      border={0}
      style={{ margin: `${CARD_SPACING}px 0` }}
    >
      <tbody>
        <tr>
          <td align="center" style={{ background: ink, borderRadius: '999px', height: '52px' }}>
            <a
              href={href}
              style={{
                display: 'inline-block',
                padding: '15px 28px',
                borderRadius: '999px',
                fontFamily: fontBody,
                fontSize: '16px',
                fontWeight: 600,
                lineHeight: '22px',
                border: `1.5px solid ${ink}`,
                background: ink,
                color: ground,
                textDecoration: 'none',
              }}
            >
              {children}
            </a>
          </td>
        </tr>
      </tbody>
    </table>
  );
}

/** The green "Paid" chip on the receipt. */
export function Chip({ children }: { children: React.ReactNode }) {
  return (
    <span
      style={{
        padding: '4px 10px',
        borderRadius: '999px',
        background: '#cfede5',
        color: '#0b5f50',
        fontSize: '12px',
        fontWeight: 500,
        display: 'inline-block',
      }}
    >
      {children}
    </span>
  );
}

export interface Fact {
  label: string;
  value: string;
}

/**
 * The receipt's label-and-value rows (the prototype's `em-facts`), as a
 * classic two-cell-per-row table: label left, value right-aligned, a soft
 * rule between rows, and the bolder total row at the foot.
 */
export function Facts({ rows, total }: { rows: Fact[]; total?: Fact }) {
  const cellShared: CSSProperties = {
    paddingTop: '10px',
    paddingBottom: '10px',
    borderBottom: `1px solid ${lineSoft}`,
    verticalAlign: 'top',
  };

  return (
    <table
      role="presentation"
      cellPadding={0}
      cellSpacing={0}
      border={0}
      width="100%"
      style={{
        margin: `${CARD_SPACING}px 0`,
        borderCollapse: 'collapse',
        borderTop: `1px solid ${lineSoft}`,
      }}
    >
      <tbody>
        {rows.map((row) => (
          <tr key={row.label}>
            <td style={{ ...cellShared, color: '#454a55', textAlign: 'left' }}>{row.label}</td>
            <td style={{ ...cellShared, textAlign: 'right', fontWeight: 500 }}>{row.value}</td>
          </tr>
        ))}
        {total ? (
          <tr>
            <td style={{ ...cellShared, color: ink, fontWeight: 600, textAlign: 'left' }}>
              {total.label}
            </td>
            <td style={{ ...cellShared, color: ink, fontWeight: 600, textAlign: 'right' }}>
              {total.value}
            </td>
          </tr>
        ) : null}
      </tbody>
    </table>
  );
}

/** The gray footer line under every Pigeon email. */
export function Footer({ children }: { children: React.ReactNode }) {
  return (
    <Text
      style={{
        margin: '20px 8px 0',
        padding: 0,
        color: textMeta,
        fontSize: '12px',
        lineHeight: '1.5',
      }}
    >
      {children}
    </Text>
  );
}
