DO $$
BEGIN
    CREATE TYPE "request_type_enum" AS ENUM ('service_request', 'problem');
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "tickets"
ADD COLUMN IF NOT EXISTS "type" "request_type_enum";
