# 0006: Payments and billing (Pigeon's own)
**Status:** accepted 2026-12-08 (the build owner, via decision cards)
**Decision:** We will run Pigeon's own billing on Stripe Billing in test mode: Fledgling free, Flock $29 per seat per month with a one-time 14-day trial, Airforce on request. Subscriptions, per-seat pricing, invoices and receipts come from Stripe; card entry happens on Stripe's hosted page and Pigeon never stores a card number (W-70, W-80). Webhook plumbing is repo code: setup/teardown scripts with dry-run modes, registered per environment.
**Context:** Track 9's criteria (trial mechanics W-69/W-71, seat proration W-72, failed payment W-74, cancellation W-75) map to Stripe Billing primitives. Test mode is fully functional and required everywhere (W-77). This is separate from the Stripe connector, which reads the customer's own Stripe account.
**Consequences:** If the owner has no Stripe account, one must be created (person-only step); webhook signing secret waits for the first deploy.
**Confirmation:** Every flow tested against Stripe test mode with seeded test clocks; no live key ever leaves production config.
**Revisit when:** Global sales tax handling becomes a requirement (Paddle would be revisited).
