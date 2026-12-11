ALTER TABLE "organization" ADD COLUMN IF NOT EXISTS "ami_reading" text DEFAULT 'redact' NOT NULL;
