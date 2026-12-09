/**
 * The emulated inbound-email sender (decision 0010's checker mechanism):
 * delivers a customer email to the intake webhook without a provider, in
 * emulated mode (CI, sandboxes, local dev). It signs the same Standard
 * Webhooks envelope the real provider sends, so the round trip exercises
 * the exact verification the webhook route runs.
 *
 * Usage:
 *   pnpm tsx scripts/email/send-inbound.ts \
 *     --base-url=http://localhost:3000 \
 *     --from="Nell Abara <nell.abara@fieldnote.example>" \
 *     --to=support@birdseed.example \
 *     --subject="Round trip" \
 *     --body="Viktor's myna is refusing to sing." \
 *     [--thread-id=<provider thread id>]
 *   # add --dry-run to print the envelope and exit
 *   # add --message-id=<id> to replay one delivery exactly (the provider
 *   # redelivers with the same message id; intake answers created: false)
 *
 * Needs EMAIL_INTAKE_WEBHOOK_SECRET — the secret the intake route
 * verifies against (the real provider's connection package mints the
 * production one; in emulated environments any value both sides agree
 * on works).
 */
import { createHmac, randomUUID } from 'node:crypto';

import { secretKeyBytes } from '../../src/integrations/email/intake-verify';

interface CliArgs {
  baseUrl: string;
  from: string;
  to: string;
  subject: string;
  body: string;
  threadId?: string;
  messageId?: string;
  dryRun: boolean;
}

function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = {
    baseUrl: '',
    from: '',
    to: '',
    subject: '',
    body: '',
    dryRun: false,
  };
  for (const arg of argv) {
    if (arg === '--dry-run') args.dryRun = true;
    else if (arg.startsWith('--base-url=')) args.baseUrl = arg.slice('--base-url='.length);
    else if (arg.startsWith('--from=')) args.from = arg.slice('--from='.length);
    else if (arg.startsWith('--to=')) args.to = arg.slice('--to='.length);
    else if (arg.startsWith('--subject=')) args.subject = arg.slice('--subject='.length);
    else if (arg.startsWith('--body=')) args.body = arg.slice('--body='.length);
    else if (arg.startsWith('--thread-id=')) args.threadId = arg.slice('--thread-id='.length);
    else if (arg.startsWith('--message-id=')) args.messageId = arg.slice('--message-id='.length);
  }
  if (!args.baseUrl || !args.from || !args.to || !args.subject) {
    throw new Error(
      'Usage: send-inbound.ts --base-url=<origin> --from=<sender> --to=<support address> ' +
        '--subject=<subject> [--body=<text>] [--thread-id=<id>] [--message-id=<id>] [--dry-run]',
    );
  }
  return args;
}

/** The signature the intake route verifies: HMAC-SHA256 base64 over the Standard Webhooks key, `v1,`-prefixed. */
function sign(secret: string, id: string, timestamp: string, rawBody: string): string {
  return `v1,${createHmac('sha256', secretKeyBytes(secret))
    .update(`${id}.${timestamp}.${rawBody}`)
    .digest('base64')}`;
}

async function main(): Promise<number> {
  const args = parseArgs(process.argv.slice(2));
  const secret = process.env.EMAIL_INTAKE_WEBHOOK_SECRET;
  if (!secret && !args.dryRun) {
    console.error('EMAIL_INTAKE_WEBHOOK_SECRET is not set; the intake route will refuse.');
    return 2;
  }

  const messageId = args.messageId ?? randomUUID();
  const rawBody = JSON.stringify({
    type: 'email.received',
    created_at: new Date().toISOString(),
    data: {
      email_id: messageId,
      message_id: messageId,
      from: args.from,
      to: [args.to],
      subject: args.subject,
      body: args.body,
      thread_id: args.threadId,
    },
  });
  const id = `msg_${messageId}`;
  const timestamp = String(Math.floor(Date.now() / 1000));

  if (args.dryRun) {
    console.log(
      JSON.stringify(
        {
          url: `${args.baseUrl}/api/integrations/email/events`,
          headers: {
            'svix-id': id,
            'svix-timestamp': timestamp,
            'svix-signature': secret ? sign(secret, id, timestamp, rawBody) : '(no secret)',
          },
          body: JSON.parse(rawBody),
        },
        null,
        2,
      ),
    );
    return 0;
  }

  const response = await fetch(`${args.baseUrl}/api/integrations/email/events`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'svix-id': id,
      'svix-timestamp': timestamp,
      'svix-signature': sign(secret as string, id, timestamp, rawBody),
    },
    body: rawBody,
  });
  const payload = (await response.json()) as unknown;
  console.log(JSON.stringify(payload, null, 2));
  return response.ok ? 0 : 1;
}

main()
  .then((code) => process.exit(code))
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
