-- Migration: 20260914_refactor_users_auth
-- 
-- Strategy:
-- 1. Add new enum AccessStatus
-- 2. Add new columns (email, password_hash, access_status) as nullable
-- 3. Copy existing data (password -> password_hash, is_active -> access_status)
-- 4. Set placeholder emails for existing users (username@jararankhu.local)
-- 5. Remove old columns (password, first_name, last_name, is_active)
-- 6. Apply NOT NULL constraints and UNIQUE
-- 7. Create activation_tokens and password_reset_tokens tables

-- Step 1: Create AccessStatus enum
CREATE TYPE "AccessStatus" AS ENUM ('PENDING_ACTIVATION', 'ACTIVE', 'INACTIVE');

-- Step 2: Add new columns as nullable first
ALTER TABLE "users" 
  ADD COLUMN "email" TEXT,
  ADD COLUMN "password_hash" TEXT,
  ADD COLUMN "access_status" "AccessStatus";

-- Step 3: Migrate existing data
-- Copy password hashes
UPDATE "users" SET "password_hash" = "password";

-- Migrate is_active to access_status
UPDATE "users" SET "access_status" = CASE 
  WHEN "is_active" = true THEN 'ACTIVE'::"AccessStatus"
  ELSE 'INACTIVE'::"AccessStatus"
END;

-- Set placeholder emails based on username (for existing users without email)
UPDATE "users" SET "email" = LOWER(TRIM("username")) || '@jararankhu.local';

-- Ensure admin user has a predictable email
UPDATE "users" SET "email" = 'admin@jararankhu.local' WHERE "username" = 'admin';

-- Step 4: Make access_status NOT NULL (data is set, safe to do)
ALTER TABLE "users" ALTER COLUMN "access_status" SET NOT NULL;
ALTER TABLE "users" ALTER COLUMN "access_status" SET DEFAULT 'PENDING_ACTIVATION'::"AccessStatus";

-- Step 5: Make email NOT NULL and UNIQUE (all rows have values now)
ALTER TABLE "users" ALTER COLUMN "email" SET NOT NULL;
ALTER TABLE "users" ADD CONSTRAINT "users_email_key" UNIQUE ("email");

-- Step 6: Drop old columns
ALTER TABLE "users" 
  DROP COLUMN "password",
  DROP COLUMN "first_name",
  DROP COLUMN "last_name",
  DROP COLUMN "is_active";

-- Step 7: Create activation_tokens table
CREATE TABLE "activation_tokens" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "token_hash" TEXT NOT NULL,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "used_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "activation_tokens_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "activation_tokens" 
  ADD CONSTRAINT "activation_tokens_user_id_fkey" 
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Step 8: Create password_reset_tokens table
CREATE TABLE "password_reset_tokens" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "token_hash" TEXT NOT NULL,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "used_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "password_reset_tokens_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "password_reset_tokens" 
  ADD CONSTRAINT "password_reset_tokens_user_id_fkey" 
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
