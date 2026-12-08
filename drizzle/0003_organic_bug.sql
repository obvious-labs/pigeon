ALTER TABLE "conversation" ADD COLUMN "visitor_token" text;--> statement-breakpoint
CREATE INDEX "conversation_visitor_token_idx" ON "conversation" USING btree ("visitor_token");