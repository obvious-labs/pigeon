# 0028: Application-layer encryption for stored connector credentials

**Status:** accepted 2026-12-10

**Context:** Workspaces connect third-party services (Gmail, Slack, Stripe, Notion, and GitHub) whose access and refresh tokens are persisted in the `connector` table so background syncs, reply dispatch, and lookups can act on the workspace's behalf. Database-provider storage encryption protects disks and snapshots at the infrastructure layer, but does not prevent someone with read access to database dumps, backups, or the SQL console from reading stored credentials.

**Drivers:**
- Protect customer connector credentials against database-layer disclosure (leaked dumps, backups, copied branches, or read-only database access) using Node's built-in cryptography with zero new runtime dependencies.
- Bind every ciphertext to its owning workspace, connector kind, and column so values cannot be transplanted across rows or tenants.
- Support zero-downtime key rotation and rollback-safe rollouts without schema migrations or exposing key material in SQL.
- Keep credential encryption keys independent from `BETTER_AUTH_SECRET` so rotating one secret does not invalidate the other.

**Decision:**
1. **Algorithm and envelope:** Encrypt stored connector credentials with AES-256-GCM using `node:crypto` (`src/core/connectors/crypto.ts`). Each encryption generates a fresh 12-byte random IV and binds additional authenticated data (`AAD`) equal to `${organizationId}:${kind}:${column}`. Ciphertexts are stored in the existing text columns as unpadded base64url segments:
   `pgn1.<keyId>.<iv>.<ciphertext>.<tag>`
2. **Key management and access:** Keys are supplied through a dedicated environment variable, `CREDENTIAL_ENCRYPTION_KEYS`, formatted as comma-separated `<id>:<base64-32-bytes>` entries (e.g. `2:<new>,1:<old>`). The first entry encrypts new writes; every entry in the ring can decrypt. `src/env.ts` validates unique key IDs and exact 32-byte decoded key lengths at boot and requires the variable in `preview` and `production` (sandbox and CI use a fixed development-only fallback key). In Vercel, `CREDENTIAL_ENCRYPTION_KEYS` is stored as a sensitive environment variable accessible only to runtime deployments and authorized project administrators. Distinct keys should be used per isolated database environment.
3. **Key rotation procedure:**
   1. Generate a new 32-byte key: `openssl rand -base64 32`.
   2. Prepend the new entry to `CREDENTIAL_ENCRYPTION_KEYS` (`2:<new>,1:<old>`) and deploy so new writes use the new key while existing rows remain readable.
   3. Run the re-encryption script in dry-run mode, then apply:
      `pnpm tsx scripts/db/encrypt-credentials.ts --reencrypt` followed by `--reencrypt --apply`.
   4. Confirm zero rows remain on the retired key ID (`access_token LIKE 'pgn1.1.%'` or `refresh_token LIKE 'pgn1.1.%'`).
   5. Remove the retired key from `CREDENTIAL_ENCRYPTION_KEYS` and deploy.
   6. Record the rotation date and verification count in the operational audit log.
4. **Key-loss recovery:** Because keys are never stored in the database, losing an active key renders affected ciphertexts undecryptable. Decryption failures raise a typed `CredentialDecryptionError` containing only non-secret context (`organizationId`, `kind`, `column`, `reason`), transition the affected connector to `needs_attention`, and are recovered by workspace owners reconnecting their integrations to mint fresh credentials.
5. **Security boundary and accepted risks:** Application-layer encryption protects against database-layer exposure; it does not protect against compromise of the running application or its environment variables. Short-lived, revocable `session.token` values read on every request are intentionally out of scope and accepted as a documented risk.

**Consequences:**
- Deployed environments (`preview` and `production`) require `CREDENTIAL_ENCRYPTION_KEYS` at boot alongside `BETTER_AUTH_SECRET` and `RESEND_API_KEY`; self-hosters generate it once during setup.
- All decryption errors fail closed without logging key material, plaintext, or ciphertext, and isolate failures to the affected workspace's connector.
- Multi-key support enables routine key rotation without downtime or database schema changes.

**Confirmation:**
- `src/core/connectors/crypto.test.ts` pins round-trip encryption, random IV uniqueness, tamper detection across IV/ciphertext/auth tag, AAD binding per segment, unknown key ID rejection, and multi-key rotation reads.
- `src/env.test.ts` and `src/core/shared/deploy-button.test.ts` pin `CREDENTIAL_ENCRYPTION_KEYS` parsing, validation, and boot requirements.
- `scripts/vercel/doctor.test.ts` and `pnpm vercel:doctor` confirm `CREDENTIAL_ENCRYPTION_KEYS` is configured across expected Vercel targets.

**Revisit when:** Compliance or tenancy requirements call for an external KMS (envelope encryption with per-record DEKs) or per-workspace keys. The versioned `pgn1.<keyId>` prefix accommodates a new envelope version (`pgn2`) without redesigning storage.
