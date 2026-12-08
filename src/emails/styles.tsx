/**
 * Shared layout pieces for every Pigeon email, matching the emails
 * prototype's `em-*` classes (design/prototypes/emails.html). Email HTML
 * uses inline styles: no external CSS reaches an inbox.
 *
 * Two families, per the prototype:
 * - Card emails (Pigeon's own mail: sign-in, invite, trial ending,
 *   payment failed, receipt) render on the ground background with a
 *   bordered card and the pigeon wordmark.
 * - Plain emails (mail to a workspace's customers) render on white with
 *   no card: just the letter, an optional note, and quoted history.
 */
import type { CSSProperties } from 'react';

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

export const pageWidth = 560;

export const pageStyle: CSSProperties = {
  margin: '0 auto',
  padding: '24px',
  maxWidth: pageWidth,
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

/** One quoted message in a plain email's history. */
export const quoteStyle: CSSProperties = {
  marginTop: '24px',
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

/** The pigeon wordmark at the top of a card email. */
export function Wordmark() {
  return (
    <Text
      style={{
        margin: 0,
        fontFamily: '"Bricolage Grotesque", sans-serif',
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
  return (
    <div
      style={{
        background: surface,
        border: `1px solid ${line}`,
        borderRadius: '16px',
        padding: '28px',
        display: 'flex',
        flexDirection: 'column',
        gap: '16px',
        alignItems: 'flex-start',
        fontSize: '15px',
        lineHeight: '1.6',
      }}
    >
      {children}
    </div>
  );
}

/** The email's title inside a card. */
export function CardTitle({ children }: { children: React.ReactNode }) {
  return (
    <Text
      style={{
        margin: 0,
        fontFamily: '"Bricolage Grotesque", sans-serif',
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
  return (
    <a
      href={href}
      style={{
        minHeight: '52px',
        padding: '0 28px',
        whiteSpace: 'nowrap',
        borderRadius: '999px',
        font: `600 16px ${fontBody}`,
        border: `1.5px solid ${ink}`,
        background: ink,
        color: ground,
        textDecoration: 'none',
        display: 'inline-flex',
        justifyContent: 'center',
        alignItems: 'center',
      }}
    >
      {children}
    </a>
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
        display: 'inline-flex',
        alignItems: 'center',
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

/** The receipt's label-and-value rows (the prototype's `em-facts`). */
export function Facts({ rows, total }: { rows: Fact[]; total?: Fact }) {
  return (
    <dl
      style={{
        margin: 0,
        alignSelf: 'stretch',
        borderTop: `1px solid ${lineSoft}`,
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {rows.map((row) => (
        <div
          key={row.label}
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            gap: '18px',
            padding: '10px 0',
            borderBottom: `1px solid ${lineSoft}`,
          }}
        >
          <dt style={{ color: '#454a55' }}>{row.label}</dt>
          <dd style={{ margin: 0, textAlign: 'right', fontWeight: 500 }}>{row.value}</dd>
        </div>
      ))}
      {total ? (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            gap: '18px',
            padding: '10px 0',
          }}
        >
          <dt style={{ color: ink, fontWeight: 600 }}>{total.label}</dt>
          <dd style={{ margin: 0, textAlign: 'right', color: ink, fontWeight: 600 }}>
            {total.value}
          </dd>
        </div>
      ) : null}
    </dl>
  );
}

/** The gray footer line under every Pigeon email. */
export function Footer({ children }: { children: React.ReactNode }) {
  return (
    <Text
      style={{
        margin: '0 8px',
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
