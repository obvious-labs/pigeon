ALTER TABLE "activity_log" ALTER COLUMN "conversation_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "pigeonhole" ADD COLUMN "goes_to" text;