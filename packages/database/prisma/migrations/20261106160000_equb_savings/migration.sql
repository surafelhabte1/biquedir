BEGIN;

-- Member-submitted saving payments awaiting admin approval.
-- allocations_json holds [{ obligationId, amount }] so one submission can cover several rounds.
CREATE TABLE "equb"."saving_payment_request" (
  "request_id"             UUID         NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id"              UUID         NOT NULL,
  "equb_cycle_id"          UUID         NOT NULL,
  "cycle_participation_id" UUID         NOT NULL,
  "submitted_by_person_id" UUID         NOT NULL,
  "amount"                 NUMERIC(19,4) NOT NULL,
  "currency"               CHAR(3)      NOT NULL DEFAULT 'ETB',
  "payment_method"         TEXT         NOT NULL,
  "paid_at"                TIMESTAMPTZ  NOT NULL,
  "external_reference"     VARCHAR(200),
  "evidence_url"           VARCHAR(1000),
  "member_note"            VARCHAR(1000),
  "allocations_json"       JSONB        NOT NULL DEFAULT '[]',
  "status"                 TEXT         NOT NULL DEFAULT 'PENDING',
  "submitted_at"           TIMESTAMPTZ  NOT NULL DEFAULT now(),
  "reviewed_at"            TIMESTAMPTZ,
  "reviewed_by_user_id"    UUID,
  "review_note"            VARCHAR(1000),
  "approved_payment_id"    UUID,

  CONSTRAINT "pk_equb_saving_payment_request" PRIMARY KEY ("request_id"),
  CONSTRAINT "ck_equb_saving_request_amount" CHECK ("amount" > 0),
  CONSTRAINT "ck_equb_saving_request_status"
    CHECK ("status" IN ('PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN')),
  CONSTRAINT "fk_equb_saving_request_tenant"
    FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant" ("tenant_id"),
  CONSTRAINT "fk_equb_saving_request_cycle"
    FOREIGN KEY ("equb_cycle_id") REFERENCES "equb"."cycle" ("equb_cycle_id"),
  CONSTRAINT "fk_equb_saving_request_participation"
    FOREIGN KEY ("cycle_participation_id") REFERENCES "equb"."cycle_participation" ("cycle_participation_id"),
  CONSTRAINT "fk_equb_saving_request_person"
    FOREIGN KEY ("submitted_by_person_id") REFERENCES "platform"."person" ("person_id"),
  CONSTRAINT "fk_equb_saving_request_reviewer"
    FOREIGN KEY ("reviewed_by_user_id") REFERENCES "platform"."user_account" ("user_id"),
  CONSTRAINT "fk_equb_saving_request_payment"
    FOREIGN KEY ("approved_payment_id") REFERENCES "finance"."payment" ("payment_id")
);

CREATE INDEX "ix_equb_saving_request_cycle_status"
  ON "equb"."saving_payment_request" ("tenant_id", "equb_cycle_id", "status", "submitted_at" DESC);

CREATE INDEX "ix_equb_saving_request_participation"
  ON "equb"."saving_payment_request" ("cycle_participation_id", "submitted_at" DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "equb"."saving_payment_request" TO biquedir_app;

-- Savings permissions. Recording is the Collector's core duty, so they get it here
-- alongside the officers who could already manage participation.
DO $$
DECLARE item record;
BEGIN
  FOR item IN SELECT * FROM (VALUES
    ('EQUB_SAVING_READ', 'Read EQUB cycle saving schedules, recorded savings, and member payment requests.'),
    ('EQUB_SAVING_RECORD', 'Record EQUB member savings, mark missed rounds, and review member payment requests.')
  ) AS definitions(code, description)
  LOOP
    INSERT INTO platform.permission(permission_code, description)
      VALUES (item.code, item.description)
      ON CONFLICT (permission_code) DO NOTHING;
  END LOOP;

  INSERT INTO platform.role_permission(role_id, permission_id)
  SELECT role.role_id, permission.permission_id
  FROM platform.role
  JOIN platform.tenant ON tenant.tenant_id = role.tenant_id AND tenant.tenant_type = 'EQUB'
  CROSS JOIN platform.permission
  WHERE role.role_code IN ('TENANT_ADMIN', 'CHAIRPERSON', 'SECRETARY', 'COLLECTOR')
    AND permission.permission_code IN ('EQUB_SAVING_READ', 'EQUB_SAVING_RECORD')
  ON CONFLICT DO NOTHING;
END $$;

COMMIT;
