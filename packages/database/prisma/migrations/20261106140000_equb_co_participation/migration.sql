-- Add contribution_fraction to cycle_participation (default 1.0 = full payer)
ALTER TABLE "equb"."cycle_participation"
  ADD COLUMN "contribution_fraction" DECIMAL(8,4) NOT NULL DEFAULT 1.0;

ALTER TABLE "equb"."cycle_participation"
  ADD CONSTRAINT "ck_equb_participation_fraction_positive"
  CHECK ("contribution_fraction" > 0 AND "contribution_fraction" <= 100);

-- Co-participants share one position with the primary holder
CREATE TABLE "equb"."cycle_co_participation" (
  "co_participation_id"      UUID        NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id"                UUID        NOT NULL,
  "equb_cycle_id"            UUID        NOT NULL,
  "primary_participation_id" UUID        NOT NULL,
  "person_id"                UUID        NOT NULL,
  "contribution_fraction"    DECIMAL(8,4) NOT NULL,
  "current_status"           TEXT        NOT NULL DEFAULT 'ACTIVE',
  "joined_at"                TIMESTAMPTZ NOT NULL DEFAULT now(),
  "created_at"               TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT "pk_equb_co_participation" PRIMARY KEY ("co_participation_id"),
  CONSTRAINT "ck_equb_co_participation_fraction_positive"
    CHECK ("contribution_fraction" > 0 AND "contribution_fraction" <= 100),
  CONSTRAINT "fk_equb_co_participation_tenant"
    FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant" ("tenant_id"),
  CONSTRAINT "fk_equb_co_participation_cycle"
    FOREIGN KEY ("equb_cycle_id") REFERENCES "equb"."cycle" ("equb_cycle_id"),
  CONSTRAINT "fk_equb_co_participation_primary"
    FOREIGN KEY ("primary_participation_id") REFERENCES "equb"."cycle_participation" ("cycle_participation_id"),
  CONSTRAINT "fk_equb_co_participation_person"
    FOREIGN KEY ("person_id") REFERENCES "platform"."person" ("person_id")
);

CREATE INDEX "ix_equb_co_participation_primary"
  ON "equb"."cycle_co_participation" ("primary_participation_id");

CREATE INDEX "ix_equb_co_participation_cycle_person"
  ON "equb"."cycle_co_participation" ("equb_cycle_id", "person_id");

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "equb"."cycle_co_participation" TO biquedir_app;
