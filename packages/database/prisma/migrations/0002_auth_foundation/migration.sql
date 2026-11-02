-- BIQUEDIR
-- Migration: 0002_auth_foundation
--
-- Purpose:
--   Introduce Better Auth persistence without altering the existing
--   BIQUEDIR domain schema or replacing platform.user_account.
--
-- Architecture:
--   auth.*                    = authentication persistence
--   platform.user_account    = BIQUEDIR application/business identity
--
-- Important:
--   Runtime-role provisioning is intentionally NOT part of this
--   schema migration.
--
--   Better Auth tables are global authentication infrastructure and
--   intentionally do NOT use BIQUEDIR tenant RLS.

-- ============================================================
-- AUTH SCHEMA
-- ============================================================

CREATE SCHEMA IF NOT EXISTS "auth";

-- ============================================================
-- BETTER AUTH USER
-- ============================================================

CREATE TABLE "auth"."user" (
    "id" UUID NOT NULL DEFAULT pg_catalog.gen_random_uuid(),
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "email_verified" BOOLEAN NOT NULL DEFAULT false,
    "image" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "user_pkey"
        PRIMARY KEY ("id")
);

-- ============================================================
-- BETTER AUTH SESSION
-- ============================================================

CREATE TABLE "auth"."session" (
    "id" UUID NOT NULL DEFAULT pg_catalog.gen_random_uuid(),
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "token" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "ip_address" TEXT,
    "user_agent" TEXT,
    "user_id" UUID NOT NULL,

    CONSTRAINT "session_pkey"
        PRIMARY KEY ("id")
);

-- ============================================================
-- BETTER AUTH ACCOUNT
-- ============================================================

CREATE TABLE "auth"."account" (
    "id" UUID NOT NULL DEFAULT pg_catalog.gen_random_uuid(),
    "account_id" TEXT NOT NULL,
    "provider_id" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "access_token" TEXT,
    "refresh_token" TEXT,
    "id_token" TEXT,
    "access_token_expires_at" TIMESTAMPTZ(6),
    "refresh_token_expires_at" TIMESTAMPTZ(6),
    "scope" TEXT,
    "password" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "account_pkey"
        PRIMARY KEY ("id")
);

-- ============================================================
-- BETTER AUTH VERIFICATION
-- ============================================================

CREATE TABLE "auth"."verification" (
    "id" UUID NOT NULL DEFAULT pg_catalog.gen_random_uuid(),
    "identifier" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "verification_pkey"
        PRIMARY KEY ("id")
);

-- ============================================================
-- AUTH INDEXES
-- ============================================================

CREATE UNIQUE INDEX "user_email_key"
    ON "auth"."user"("email");

CREATE UNIQUE INDEX "session_token_key"
    ON "auth"."session"("token");

CREATE INDEX "session_user_id_idx"
    ON "auth"."session"("user_id");

CREATE INDEX "account_user_id_idx"
    ON "auth"."account"("user_id");

CREATE INDEX "verification_identifier_idx"
    ON "auth"."verification"("identifier");

-- ============================================================
-- BIQUEDIR TO BETTER AUTH IDENTITY BRIDGE
-- ============================================================

ALTER TABLE "platform"."user_account"
    ADD COLUMN "auth_user_id" UUID;

CREATE UNIQUE INDEX "user_account_auth_user_id_key"
    ON "platform"."user_account"("auth_user_id");

-- Preserve BIQUEDIR business/audit identity.
-- Deleting an authentication identity must not cascade-delete
-- platform.user_account or its business history.

ALTER TABLE "platform"."user_account"
    ADD CONSTRAINT "user_account_auth_user_id_fkey"
    FOREIGN KEY ("auth_user_id")
    REFERENCES "auth"."user"("id")
    ON DELETE RESTRICT
    ON UPDATE CASCADE;

-- ============================================================
-- BETTER AUTH INTERNAL RELATIONSHIPS
-- ============================================================

ALTER TABLE "auth"."session"
    ADD CONSTRAINT "session_user_id_fkey"
    FOREIGN KEY ("user_id")
    REFERENCES "auth"."user"("id")
    ON DELETE CASCADE
    ON UPDATE CASCADE;

ALTER TABLE "auth"."account"
    ADD CONSTRAINT "account_user_id_fkey"
    FOREIGN KEY ("user_id")
    REFERENCES "auth"."user"("id")
    ON DELETE CASCADE
    ON UPDATE CASCADE;
