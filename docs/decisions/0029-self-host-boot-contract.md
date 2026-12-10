# 0029: The self-host boot contract is three values

**Status:** accepted 2026-12-10 (build owner decision; supersedes the two-value
boot wording the self-hosting docs shipped in PR #335)

**Context:** PR #335 trimmed the Deploy with Vercel button and the self-hosting
docs to two boot values (`BETTER_AUTH_SECRET`, `RESEND_API_KEY`) while
credential encryption was still landing. PR #342 then added application-layer
encryption for stored connector credentials (decision 0028), whose key ring —
`CREDENTIAL_ENCRYPTION_KEYS` — `src/env.ts` requires at boot in preview and
production. The deploy button's env list and the docs' badge disagreed about
which promise was current, and the byte-for-byte test that pins the README and
self-hosting badges to `deployButtonUrl()` caught the drift on main.

**Decision:**

1. The self-host boot contract is **three values**: `BETTER_AUTH_SECRET`,
   `RESEND_API_KEY`, and `CREDENTIAL_ENCRYPTION_KEYS`. Preview and production
   refuse to boot without all three, exactly as `src/env.ts` validates.
2. `CREDENTIAL_ENCRYPTION_KEYS` stays boot-required in production: encrypted
   credentials are the default, not an opt-in, and a deployment that boots
   without the key ring must not be able to store plaintext credentials.
3. The two-value promise is superseded everywhere it appears: the README badge,
   the self-hosting doc's under-button copy, its what-to-gather steps, and its
   environment-variables table, which gains a `CREDENTIAL_ENCRYPTION_KEYS` row
   with generation instructions (`openssl rand -base64 32`, the
   `<id>:<base64>` format from `src/env.ts`).
4. Self-hosters set the key ring once during setup; rotation stays optional
   and follows decision 0028's procedure. Sandbox and CI keep the
   development-only fallback key that `src/env.ts` already provides.

**Consequences:**

- The deploy button's pre-created env list (three keys) and every doc surface
  that carries the badge or names the boot values agree, enforced by the
  deploy-button test's byte-for-byte comparison against `deployButtonUrl()`.
- New self-hosters create one more value during setup than PR #335 promised;
  in exchange, stored connector credentials are encrypted from the first boot.
- This record, not PR #335's two-value wording, is the standing boot contract
  until a later owner decision revisits it.
