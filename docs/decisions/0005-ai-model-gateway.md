# 0005: AI model and gateway
**Status:** accepted 2026-12-08 (the build owner, via decision cards)
**Decision:** We will route all model calls through the Vercel AI Gateway: a top-tier primary model with a fallback model, pinned by the AI adapter package at build time from the gateway's current catalog. Every test, CI run and sandbox uses a scripted test double with a forced failure mode, which is the fault switch for W-33 (model down: messages still arrive, show "Needs you", nothing lost). Demos and checker walks use the real model.
**Context:** The criteria test behavior (60% confidence floor W-30, $200 refund cap W-29, handoff reasons), not a vendor. Dependency rules prefer the platform gateway over aggregators.
**Consequences:** Model identity is a config value; swapping vendors is a routing change.
**Confirmation:** The adapter refuses real credentials off production (startup guard); the double's failure mode is exercised in a W-33 test.
**Revisit when:** A capability the top models lack becomes load-bearing.
