CREATE TABLE "flock_update" (
	"id" text PRIMARY KEY NOT NULL,
	"flock_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"body" text NOT NULL,
	"sent_by_id" text,
	"sent_by_name" text NOT NULL,
	"told_count" integer DEFAULT 0 NOT NULL,
	"failed_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "flock_hunch" ADD COLUMN "customer_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "flock_update" ADD CONSTRAINT "flock_update_flock_id_flock_id_fk" FOREIGN KEY ("flock_id") REFERENCES "public"."flock"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "flock_update" ADD CONSTRAINT "flock_update_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "flock_update" ADD CONSTRAINT "flock_update_sent_by_id_user_id_fk" FOREIGN KEY ("sent_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "flock_update_flock_idx" ON "flock_update" USING btree ("flock_id","created_at");