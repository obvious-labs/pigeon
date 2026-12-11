/**
 * Pigeon's own emails: the sign-in link, the invitation, the trial ending,
 * a failed payment, and the receipt. Every one comes from the one sender
 * constant (Q-10) and matches the emails prototype word for word.
 */
import { Html, Preview, Text } from '@react-email/components';

import { getEnv } from '@/env';

import {
  Button,
  Card,
  CardTitle,
  Chip,
  Facts,
  Footer,
  Wordmark,
  pageStyle,
  paragraphStyle,
  smallStyle,
  type Fact,
} from './styles';

const ground = '#f2f3ef';

/**
 * The one sender for every email Pigeon sends about itself (Q-10):
 * EMAIL_FROM, defaulting to the hosted product's address, so hosted behavior
 * is unchanged and a self-hoster's every sender follows their own address.
 * Read at send time, never at import, per the env.ts lazy contract.
 */
export function pigeonSender(): string {
  return getEnv().emailFrom;
}

function CardPage({ preview, children }: { preview: string; children: React.ReactNode }) {
  return (
    <Html lang="en">
      <Preview>{preview}</Preview>
      <body style={{ margin: 0, padding: 0, background: ground }}>
        <div style={pageStyle}>{children}</div>
      </body>
    </Html>
  );
}

export interface SignInEmailProps {
  address: string;
  signInUrl: string;
  /**
   * The recipient's own workspace name. Undefined during first run, before
   * the person's workspace exists — the footer then greets no team.
   */
  workspaceName?: string;
}

/** "Your sign-in link for Pigeon" (W-1). */
export function SignInEmail({ address, signInUrl, workspaceName }: SignInEmailProps) {
  return (
    <CardPage preview="Your sign-in link for Pigeon">
      <Wordmark />
      <Card>
        <CardTitle>Your sign-in link for Pigeon</CardTitle>
        <Text style={paragraphStyle}>Press the button to sign in to Pigeon as {address}.</Text>
        <Button href={signInUrl}>Sign in to Pigeon</Button>
        <Text style={smallStyle}>The link works once, for 15 minutes.</Text>
        <Text style={smallStyle}>If you didn&apos;t ask for this, ignore it.</Text>
      </Card>
      <Footer>
        {workspaceName
          ? `Pigeon, the shared support inbox for ${workspaceName}. You get this email because you're on ${workspaceName}'s team.`
          : 'Pigeon, the shared support inbox. You get this email because you asked for a sign-in link.'}
      </Footer>
    </CardPage>
  );
}

export interface InviteEmailProps {
  inviterName: string;
  inviterRole: string;
  workspaceName: string;
  inviteUrl: string;
}

/** "Wren Castellanos invited you to Bird Seed on Pigeon" (W-61, W-79). */
export function InviteEmail({
  inviterName,
  inviterRole,
  workspaceName,
  inviteUrl,
}: InviteEmailProps) {
  // The blank-name invitation (W-79) rendered " invited you to…" and
  // ", a teammate , invited you" — undefined and '' both draw empty in JSX.
  // Refuse here, where the words are made, so a missing name fails a test
  // (and an operator's logs) instead of silently shipping a blank email.
  if (inviterName.trim() === '') {
    throw new Error(
      'InviteEmail requires the inviter’s name (W-79): a blank renders " invited you to…".',
    );
  }
  if (workspaceName.trim() === '') {
    throw new Error(
      'InviteEmail requires the workspace name (W-79): a blank renders "Join  on Pigeon".',
    );
  }
  return (
    <CardPage preview={`${inviterName} invited you to ${workspaceName} on Pigeon`}>
      <Wordmark />
      <Card>
        <CardTitle>Join {workspaceName} on Pigeon</CardTitle>
        <Text style={paragraphStyle}>
          {inviterName}, {inviterRole} at {workspaceName}, invited you to answer {workspaceName}
          &apos;s customers with the team.
        </Text>
        <Text style={paragraphStyle}>
          Press the button and you&apos;re in. There&apos;s nothing to set up.
        </Text>
        <Button href={inviteUrl}>Join {workspaceName}</Button>
        <Text style={smallStyle}>
          If you weren&apos;t expecting this, ignore it. Nothing happens until you press the button.
        </Text>
      </Card>
      <Footer>
        Pigeon, the shared support inbox {workspaceName} uses. You get this email because{' '}
        {inviterName} invited you.
      </Footer>
    </CardPage>
  );
}

export interface TrialEndingEmailProps {
  workspaceName: string;
  planName: string;
  seats: number;
  monthlyPrice: string;
  endDate: string;
  firstPaymentDate: string;
  addCardUrl: string;
}

/** "Your Flock trial ends on December 1" (W-71). */
export function TrialEndingEmail({
  workspaceName,
  planName,
  seats,
  monthlyPrice,
  endDate,
  firstPaymentDate,
  addCardUrl,
}: TrialEndingEmailProps) {
  return (
    <CardPage preview={`Your ${planName} trial ends on ${endDate}`}>
      <Wordmark />
      <Card>
        <CardTitle>
          Your {planName} trial ends on {endDate}
        </CardTitle>
        <Text style={paragraphStyle}>
          {workspaceName}&apos;s {planName} trial ends in three days, on {endDate}, and there&apos;s
          no card on file yet.
        </Text>
        <Text style={paragraphStyle}>
          Add a card to keep {planName}: {monthlyPrice} a month for {seats} seats, with the first
          payment on {firstPaymentDate}. Nothing is charged before then.
        </Text>
        <Text style={paragraphStyle}>
          If no card is added, {workspaceName} goes back to Fledgling on {endDate}. Nothing is
          deleted and no message is lost. Everyone can still read everything, and two seats can
          reply: you and the person who joined first.
        </Text>
        <Button href={addCardUrl}>Add a card</Button>
      </Card>
      <Footer>
        Pigeon, the shared support inbox for {workspaceName}. You get this email because you&apos;re
        on {workspaceName}&apos;s team.
      </Footer>
    </CardPage>
  );
}

export interface PaymentFailedEmailProps {
  workspaceName: string;
  planName: string;
  amount: string;
  cardBrand: string;
  cardLast4: string;
  failedOn: string;
  nextTryDate: string;
  finalDate: string;
  updateCardUrl: string;
}

/** "Your last payment didn't go through." (W-74). */
export function PaymentFailedEmail({
  workspaceName,
  planName,
  amount,
  cardBrand,
  cardLast4,
  failedOn,
  nextTryDate,
  finalDate,
  updateCardUrl,
}: PaymentFailedEmailProps) {
  return (
    <CardPage preview="Your last payment didn't go through.">
      <Wordmark />
      <Card>
        <CardTitle>Your last payment didn&apos;t go through.</CardTitle>
        <Text style={paragraphStyle}>
          We couldn&apos;t take {amount} for {workspaceName}&apos;s {planName} plan from the{' '}
          {cardBrand} ending {cardLast4} on {failedOn}.
        </Text>
        <Text style={paragraphStyle}>
          Pigeon keeps working while we try the payment again for 14 days, until {finalDate}. The
          next try is on {nextTryDate}.
        </Text>
        <Text style={paragraphStyle}>
          Update the card and we&apos;ll try again straight away. If it still hasn&apos;t gone
          through by {finalDate}, {workspaceName} moves to Fledgling. Nothing is deleted.
        </Text>
        <Button href={updateCardUrl}>Update card</Button>
      </Card>
      <Footer>
        Pigeon, the shared support inbox for {workspaceName}. You get this email because you manage{' '}
        {workspaceName}&apos;s billing.
      </Footer>
    </CardPage>
  );
}

export interface ReceiptEmailProps {
  date: string;
  workspaceName: string;
  planName: string;
  seats: number;
  seatPrice: string;
  cardBrand: string;
  cardLast4: string;
  total: string;
  nextPaymentAmount: string;
  nextPaymentDate: string;
  receiptUrl: string;
}

/** "Your Pigeon receipt for November 18" (W-73). */
export function ReceiptEmail({
  date,
  workspaceName,
  planName,
  seats,
  seatPrice,
  cardBrand,
  cardLast4,
  total,
  nextPaymentAmount,
  nextPaymentDate,
  receiptUrl,
}: ReceiptEmailProps) {
  const facts: Fact[] = [
    { label: 'Date', value: date },
    { label: 'Workspace', value: workspaceName },
    { label: 'Plan', value: `${planName}, ${seats} seats` },
    { label: 'Each seat', value: `${seatPrice} a month` },
    { label: 'Paid with', value: `${cardBrand} ending ${cardLast4}` },
    { label: 'Status', value: 'Paid' },
  ];
  return (
    <CardPage preview={`Your Pigeon receipt for ${date}`}>
      <Wordmark />
      <Card>
        <Chip>Paid</Chip>
        <CardTitle>Receipt for {date}</CardTitle>
        <Text style={paragraphStyle}>
          Thanks. Here is the receipt for {workspaceName}&apos;s {planName} plan.
        </Text>
        <Facts rows={facts} total={{ label: 'Total', value: total }} />
        <Button href={receiptUrl}>Download receipt</Button>
        <Text style={smallStyle}>
          Every receipt is also in Billing. The next payment is {nextPaymentAmount} on{' '}
          {nextPaymentDate}.
        </Text>
      </Card>
      <Footer>
        Pigeon, the shared support inbox for {workspaceName}. You get this email because you manage{' '}
        {workspaceName}&apos;s billing.
      </Footer>
    </CardPage>
  );
}

export interface ExportEmailProps {
  ownerName: string;
  workspaceName: string;
  exportUrl: string;
  /** How long the link works, in words: "24 hours". */
  expiresInWords: string;
}

/** The workspace export's download link (issue #332), sent only to the
 * owner who asked for it. The words say what the file holds and when the
 * link dies, so a surprise recipient knows what arrived and what to do. */
export function ExportEmail({
  ownerName,
  workspaceName,
  exportUrl,
  expiresInWords,
}: ExportEmailProps) {
  if (workspaceName.trim() === '') {
    throw new Error(
      'ExportEmail requires the workspace name (W-79): a blank renders a blank join.',
    );
  }
  return (
    <CardPage preview={`Your ${workspaceName} export is ready`}>
      <Wordmark />
      <Card>
        <CardTitle>Your {workspaceName} export is ready</CardTitle>
        <Text style={paragraphStyle}>
          {ownerName}, the export of {workspaceName} you asked for is ready. It is one JSON file
          with every conversation and message, the people and their roles, and the workspace&apos;s
          settings.
        </Text>
        <Button href={exportUrl}>Download the export</Button>
        <Text style={smallStyle}>The link works for {expiresInWords}, then it stops working.</Text>
        <Text style={smallStyle}>
          The file holds customer conversations, so keep it somewhere safe and delete it when you
          are done with it. If you didn&apos;t ask for this, ignore it: nothing else was sent and
          the link only opens for you.
        </Text>
      </Card>
      <Footer>
        Pigeon, the shared support inbox for {workspaceName}. You get this email because you asked
        for an export of {workspaceName}&apos;s data.
      </Footer>
    </CardPage>
  );
}
