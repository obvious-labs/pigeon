CREATE TABLE "connector_vote" (
	"id" text PRIMARY KEY NOT NULL,
	"connector_key" text NOT NULL,
	"person_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "connector_vote" ADD CONSTRAINT "connector_vote_person_id_user_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "connector_vote_person_key_unique" ON "connector_vote" USING btree ("person_id","connector_key");--> statement-breakpoint
CREATE INDEX "connector_vote_key_idx" ON "connector_vote" USING btree ("connector_key");