/**
 * The emails a workspace sends its own customers: Ami's reply, a holding
 * reply, a person's reply, a chat answered by email, a flock update, and
 * the Return flight note. Each comes from "Ami at <workspace>" or the
 * person's name "at <workspace>", at the workspace's support address, in
 * the customer's own thread (Q-10), and matches the emails prototype word
 * for word.
 *
 * The letters themselves are props, not literals: Q-9 forbids a fixed
 * template's words, so Ami's drafts and a person's replies arrive written
 * from the customer's own facts. The template owns the structure (greeting,
 * the written-by note, the quoted history); the tests pin the prototype's
 * exact words as the fixtures.
 */
import { Html, Preview, Text } from '@react-email/components';

import {
  noteStyle,
  pageStyle,
  paragraphGapStyle,
  paragraphStyle,
  quoteBodyStyle,
  quoteCellStyle,
  quoteWhenStyle,
  quoteWhoStyle,
} from './styles';

const white = '#ffffff';

export interface QuotedMessage {
  /** Who the quote is from, as the prototype shows it ("Nell Abara", "Ami at Bird Seed"). */
  who: string;
  when: string;
  body: string;
}

function PlainPage({ preview, children }: { preview: string; children: React.ReactNode }) {
  return (
    <Html lang="en">
      <Preview>{preview}</Preview>
      <body style={{ margin: 0, padding: 0, background: white }}>
        <div style={pageStyle}>{children}</div>
      </body>
    </Html>
  );
}

/** One quoted message at the foot of a plain email. */
function Quote({ message }: { message: QuotedMessage }) {
  // Email clients render the indent and left rule more reliably on a
  // table cell than on a div, so the quote is one td.
  return (
    <table role="presentation" cellPadding={0} cellSpacing={0} border={0} width="100%">
      <tbody>
        <tr>
          <td style={quoteCellStyle}>
            <Text style={quoteWhoStyle}>{message.who}</Text>
            <Text style={quoteWhenStyle}>{message.when}</Text>
            <Text style={quoteBodyStyle}>{message.body}</Text>
          </td>
        </tr>
      </tbody>
    </table>
  );
}

/** The gray line above the quotes naming why the reader gets this email. */
function Note({ children }: { children: React.ReactNode }) {
  return <div style={noteStyle}>{children}</div>;
}

/** The written-by note under a letter Ami wrote. */
function WrittenByAmi({ workspaceName }: { workspaceName: string }) {
  return (
    <Note>
      Written by Ami, {workspaceName}&apos;s AI agent. Reply to this email and a person on our team
      will read it.
    </Note>
  );
}

export interface AmiReplyEmailProps {
  /** The customer's first name, as the letter opens ("Hi Nell"). */
  firstName: string;
  /** The letter, written by Ami from this customer's own facts (Q-9). */
  body: string;
  workspaceName: string;
  /** The email's subject, "Re: " plus the thread's original subject. */
  subject: string;
  quoted: QuotedMessage;
}

/** Ami's reply in the customer's own thread (C-2, W-24). */
export function AmiReplyEmail({
  firstName,
  body,
  workspaceName,
  subject,
  quoted,
}: AmiReplyEmailProps) {
  return (
    <PlainPage preview={subject}>
      <Text style={paragraphStyle}>{`Hi ${firstName}, ${body}`}</Text>
      <WrittenByAmi workspaceName={workspaceName} />
      <Quote message={quoted} />
    </PlainPage>
  );
}

export interface HoldingReplyEmailProps {
  firstName: string;
  /** The holding letter, written by Ami, naming the person who will answer (C-4). */
  body: string;
  workspaceName: string;
  subject: string;
  quoted: QuotedMessage;
}

/** The holding reply naming the person who will answer today (C-4). */
export function HoldingReplyEmail({
  firstName,
  body,
  workspaceName,
  subject,
  quoted,
}: HoldingReplyEmailProps) {
  return (
    <PlainPage preview={subject}>
      <Text style={paragraphStyle}>{`Hi ${firstName}, ${body}`}</Text>
      <WrittenByAmi workspaceName={workspaceName} />
      <Quote message={quoted} />
    </PlainPage>
  );
}

export interface PersonReplyEmailProps {
  firstName: string;
  /** The person's own words, written by them (C-2: from a person's name when a person wrote it). */
  paragraphs: string[];
  /** The person's sign-off name and title, as the prototype shows them. */
  signOff: string;
  title: string;
  workspaceName: string;
  subject: string;
  quoted: QuotedMessage[];
}

/** A person's reply in the same thread (C-5). */
export function PersonReplyEmail({
  firstName,
  paragraphs,
  signOff,
  title,
  subject,
  quoted,
}: PersonReplyEmailProps) {
  return (
    <PlainPage preview={subject}>
      <Text style={paragraphStyle}>{`Hi ${firstName},`}</Text>
      {paragraphs.map((paragraph) => (
        <Text key={paragraph} style={paragraphGapStyle}>
          {paragraph}
        </Text>
      ))}
      <Text style={paragraphGapStyle}>{signOff}</Text>
      <Text style={paragraphGapStyle}>{title}</Text>
      {quoted.map((message) => (
        <Quote key={`${message.who} ${message.when}`} message={message} />
      ))}
    </PlainPage>
  );
}

export interface ChatReplyEmailProps {
  firstName: string;
  paragraphs: string[];
  signOff: string;
  title: string;
  /** Why the answer came by email, naming the workspace's help page. */
  note: string;
  subject: string;
  quoted: QuotedMessage;
}

/** A chat answered by email after the visitor left an address (C-9). */
export function ChatReplyEmail({
  firstName,
  paragraphs,
  signOff,
  title,
  note,
  subject,
  quoted,
}: ChatReplyEmailProps) {
  return (
    <PlainPage preview={subject}>
      <Text style={paragraphStyle}>{`Hi ${firstName},`}</Text>
      {paragraphs.map((paragraph) => (
        <Text key={paragraph} style={paragraphGapStyle}>
          {paragraph}
        </Text>
      ))}
      <Text style={paragraphGapStyle}>{signOff}</Text>
      <Text style={paragraphGapStyle}>{title}</Text>
      <Note>{note}</Note>
      <Quote message={quoted} />
    </PlainPage>
  );
}

export interface FlockUpdateEmailProps {
  firstName: string;
  paragraphs: string[];
  signOff: string;
  title: string;
  /** Why this reader gets the update ("You're getting this because…"). */
  note: string;
  subject: string;
  quoted: QuotedMessage;
}

/** The update sent to a flock when its fix ships (K-9). */
export function FlockUpdateEmail({
  firstName,
  paragraphs,
  signOff,
  title,
  note,
  subject,
  quoted,
}: FlockUpdateEmailProps) {
  return (
    <PlainPage preview={subject}>
      <Text style={paragraphStyle}>{`Hi ${firstName},`}</Text>
      {paragraphs.map((paragraph) => (
        <Text key={paragraph} style={paragraphGapStyle}>
          {paragraph}
        </Text>
      ))}
      <Text style={paragraphGapStyle}>{signOff}</Text>
      <Text style={paragraphGapStyle}>{title}</Text>
      <Note>{note}</Note>
      <Quote message={quoted} />
    </PlainPage>
  );
}

export interface ReturnFlightEmailProps {
  firstName: string;
  /** The note's paragraphs, from the customer's own report (Q-9). */
  paragraphs: string[];
  /** The closing line, "Thanks for telling us." in the prototype. */
  closing: string;
  /** The gray attribution line: who wrote it and why it was sent. */
  attribution: string;
  subject: string;
}

/** The Return flight note when a flock's fix lands (K-9). */
export function ReturnFlightEmail({
  firstName,
  paragraphs,
  closing,
  attribution,
  subject,
}: ReturnFlightEmailProps) {
  return (
    <PlainPage preview={subject}>
      <Text style={paragraphStyle}>{`Hi ${firstName},`}</Text>
      {paragraphs.map((paragraph) => (
        <Text key={paragraph} style={paragraphGapStyle}>
          {paragraph}
        </Text>
      ))}
      <Text style={paragraphGapStyle}>{closing}</Text>
      <Note>{attribution}</Note>
    </PlainPage>
  );
}
