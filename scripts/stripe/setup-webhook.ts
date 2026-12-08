/**
 * The Stripe webhook setup script (decision 0006): a thin CLI over the
 * pure core in src/integrations/billing/webhook-setup.ts. Reads argv and
 * env, prints the plan's steps; the core holds every rule.
 *
 * Usage:
 *   pnpm tsx scripts/stripe/setup-webhook.ts --base-url=https://<env-host>            # register
 *   pnpm tsx scripts/stripe/setup-webhook.ts --base-url=https://<env-host> --dry-run  # print only
 *   pnpm tsx scripts/stripe/setup-webhook.ts --base-url=https://<env-host> --teardown # remove
 *
 * Needs STRIPE_TEST_SECRET_KEY (the test key for the environment) and a
 * StripeWebhookApi — the real adapter supplies one when its connection
 * package lands; until then the script prints the plan and exits 2.
 */
import {
  runWebhookRegistration,
  type StripeWebhookApi,
} from '@/integrations/billing/webhook-setup';

interface CliArgs {
  baseUrl: string;
  dryRun: boolean;
  teardown: boolean;
}

function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = { baseUrl: '', dryRun: false, teardown: false };
  for (const arg of argv) {
    if (arg === '--dry-run') args.dryRun = true;
    else if (arg === '--teardown') args.teardown = true;
    else if (arg.startsWith('--base-url=')) args.baseUrl = arg.slice('--base-url='.length);
  }
  if (!args.baseUrl) {
    throw new Error(
      'Usage: setup-webhook.ts --base-url=https://<env-host> [--dry-run] [--teardown]',
    );
  }
  return args;
}

async function main(): Promise<number> {
  const args = parseArgs(process.argv.slice(2));
  const secretKey = process.env.STRIPE_TEST_SECRET_KEY;
  if (!secretKey) {
    console.error('STRIPE_TEST_SECRET_KEY is not set; cannot reach Stripe.');
    return 2;
  }
  // The real StripeWebhookApi arrives with the adapter's connection
  // package; until then the plan is printed and the script exits 2.
  const api: StripeWebhookApi = {
    async createWebhookEndpoint() {
      throw new Error('The Stripe Billing adapter is not connected yet.');
    },
    async deleteWebhookEndpoint() {
      throw new Error('The Stripe Billing adapter is not connected yet.');
    },
  };
  const plan = await runWebhookRegistration({ baseUrl: args.baseUrl, secretKey }, api, {
    dryRun: args.dryRun,
    teardown: args.teardown,
  });
  for (const step of plan.steps) console.log(step);
  return plan.dryRun ? 0 : 2;
}

main()
  .then((code) => process.exit(code))
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
