ALTER TABLE "conversation" ADD COLUMN "ami_taken_over_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "conversation" ADD COLUMN "ami_taken_over_by_id" text;--> statement-breakpoint
ALTER TABLE "conversation" ADD CONSTRAINT "conversation_ami_taken_over_by_id_user_id_fk" FOREIGN KEY ("ami_taken_over_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;