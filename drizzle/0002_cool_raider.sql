ALTER TABLE "organization" ADD COLUMN "setup_step" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "organization" ADD COLUMN "setup_past_mail_choices" text;--> statement-breakpoint
ALTER TABLE "connector" ADD COLUMN "access_token" text;