ALTER TABLE "ami_draft" ADD COLUMN "sender_type" text DEFAULT 'ami' NOT NULL;--> statement-breakpoint
ALTER TABLE "ami_draft" ADD COLUMN "approved_by_id" text;--> statement-breakpoint
ALTER TABLE "ami_draft" ADD COLUMN "refund_approved" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "ami_draft" ADD COLUMN "refund_charge_id" text;--> statement-breakpoint
ALTER TABLE "conversation" ADD COLUMN "sort_alternative_id" text;--> statement-breakpoint
ALTER TABLE "message" ADD COLUMN "approved_by_user_id" text;--> statement-breakpoint
ALTER TABLE "ami_draft" ADD CONSTRAINT "ami_draft_approved_by_id_user_id_fk" FOREIGN KEY ("approved_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation" ADD CONSTRAINT "conversation_sort_alternative_id_pigeonhole_id_fk" FOREIGN KEY ("sort_alternative_id") REFERENCES "public"."pigeonhole"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "message" ADD CONSTRAINT "message_approved_by_user_id_user_id_fk" FOREIGN KEY ("approved_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;