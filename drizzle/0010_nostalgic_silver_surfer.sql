-- The connector statements drizzle-kit generate wanted here are already on
-- every database: main's 0008_tricky_raza added starter_prompts and
-- connected_by_id by hand with IF NOT EXISTS guards and shipped no snapshot,
-- so the generator cannot see them. Re-adding them here would fail the
-- replay with a duplicate column, so this migration carries only the two
-- handoff columns (and the 0010 snapshot keeps the healed state).
ALTER TABLE "conversation_loop_in" ADD COLUMN "looped_in_by_id" text;--> statement-breakpoint
ALTER TABLE "handoff" ADD COLUMN "suggested_user_id" text;--> statement-breakpoint
ALTER TABLE "conversation_loop_in" ADD CONSTRAINT "conversation_loop_in_looped_in_by_id_user_id_fk" FOREIGN KEY ("looped_in_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "handoff" ADD CONSTRAINT "handoff_suggested_user_id_user_id_fk" FOREIGN KEY ("suggested_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
