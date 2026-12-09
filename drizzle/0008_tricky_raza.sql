ALTER TABLE "connector" ADD COLUMN "starter_prompts" text[];--> statement-breakpoint
ALTER TABLE "connector" ADD COLUMN "connected_by_id" text;--> statement-breakpoint
ALTER TABLE "connector" ADD CONSTRAINT "connector_connected_by_id_user_id_fk" FOREIGN KEY ("connected_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;