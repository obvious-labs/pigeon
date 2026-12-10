# 0007: Background jobs and schedules
**Status:** accepted 2026-12-08 (the build owner, via decision cards)
**Decision:** We will use Vercel's platform primitives (`after()` for post-response work, Vercel cron for schedules): monthly conversation-count reset (W-67), trial reminders 3 days out (W-71), payment retries over 14 days (W-74), holding replies, and flock Return flight (K-9). Every schedule has an off-production on-demand trigger so a checker can run it without waiting for the clock, plus a time-override for deadlines (undo 10s, snooze, link expiry).
**Context:** Checker verification needs time control (verification plan, 0010).
**Confirmation:** Each job has a test against the emulated providers and a recipe for manual trigger.
**Revisit when:** A job outgrows serverless durations (Vercel Queues/Workflows).
