ALTER TABLE "feedback_note" ADD COLUMN IF NOT EXISTS "delivery_attempted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "feedback_note" ADD COLUMN IF NOT EXISTS "delivery_issue_url" text;--> statement-breakpoint
ALTER TABLE "feedback_note" ADD COLUMN IF NOT EXISTS "delivery_slack_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "feedback_note" ADD COLUMN IF NOT EXISTS "delivery_last_error" text;