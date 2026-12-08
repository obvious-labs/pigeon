/**
 * Better Auth's catch-all route: every /api/auth/* request — magic-link
 * send and verify, Google OAuth, session read, sign-out. Handlers are built
 * lazily so next build never constructs the auth instance (no secrets yet).
 */
import { toNextJsHandler } from 'better-auth/next-js';

import { getAuth } from '@/auth';

let handlers: ReturnType<typeof toNextJsHandler> | undefined;

function getHandlers() {
  handlers ??= toNextJsHandler(getAuth());
  return handlers;
}

export async function GET(request: Request) {
  return getHandlers().GET(request);
}

export async function POST(request: Request) {
  return getHandlers().POST(request);
}
