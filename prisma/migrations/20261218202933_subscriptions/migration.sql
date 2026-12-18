-- AlterTable
ALTER TABLE "Tenant" ADD COLUMN     "deleteRequestedAt" TIMESTAMPTZ;

-- CreateTable
CREATE TABLE "Plan" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "priceCents" BIGINT NOT NULL,
    "maxBranches" INTEGER NOT NULL,
    "maxStaff" INTEGER NOT NULL,
    "smsCap" INTEGER NOT NULL,
    "features" TEXT[],
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Plan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Subscription" (
    "tenantId" UUID NOT NULL,
    "planId" TEXT NOT NULL,
    "trialEndsAt" DATE,
    "paidUntil" DATE,
    "remindedFor" DATE,

    CONSTRAINT "Subscription_pkey" PRIMARY KEY ("tenantId")
);

-- CreateTable
CREATE TABLE "SubPayment" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "planId" TEXT NOT NULL,
    "months" INTEGER NOT NULL,
    "amountCents" BIGINT NOT NULL,
    "method" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "slipMime" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" TIMESTAMPTZ,
    "decidedBy" UUID,

    CONSTRAINT "SubPayment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SubPayment_status_idx" ON "SubPayment"("status");

-- CreateIndex
CREATE UNIQUE INDEX "SubPayment_tenantId_id_key" ON "SubPayment"("tenantId", "id");

-- AddForeignKey
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubPayment" ADD CONSTRAINT "SubPayment_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SubPayment" ADD CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED') AND method IN ('slip', 'online') AND months BETWEEN 1 AND 24);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['Subscription','SubPayment'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY tenant_scope ON %I USING ("tenantId" = app_tenant_id()) WITH CHECK ("tenantId" = app_tenant_id())', t);
  END LOOP;
END $$;
REVOKE DELETE ON "SubPayment" FROM salondesk_app;

-- Starting figures only. The platform admin edits them.
INSERT INTO "Plan" (id, name, "priceCents", "maxBranches", "maxStaff", "smsCap", features, "sortOrder") VALUES
  ('starter', 'Starter', 150000, 1, 3, 100, '{}', 1),
  ('standard', 'Standard', 350000, 2, 10, 300, '{marketing,export}', 2),
  ('pro', 'Pro', 750000, 10, 50, 1000, '{marketing,export}', 3);

-- Cross-salon lists for the platform admin and the renewal reminder. The
-- application checks who is asking; changes then run inside each salon's scope.
CREATE FUNCTION admin_salons() RETURNS TABLE (
  id uuid, name text, slug text, created_at timestamptz, plan text, trial_ends date, paid_until date,
  delete_requested timestamptz, pending bigint, owner_phone text, reminded_for date)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT t.id, t.name, t.slug, t."createdAt", s."planId", s."trialEndsAt", s."paidUntil", t."deleteRequestedAt",
    (SELECT count(*) FROM "SubPayment" p WHERE p."tenantId" = t.id AND p.status = 'PENDING'),
    (SELECT u."phoneNumber" FROM "Membership" m JOIN "User" u ON u.id = m."userId"
      WHERE m."tenantId" = t.id AND m.role = 'OWNER' AND m.active ORDER BY m."createdAt" LIMIT 1),
    s."remindedFor"
  FROM "Tenant" t LEFT JOIN "Subscription" s ON s."tenantId" = t.id ORDER BY t."createdAt" DESC
$$;
CREATE FUNCTION admin_pending_payments() RETURNS TABLE (
  id uuid, tenant_id uuid, salon text, plan text, months int, amount bigint, method text, created_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.id, p."tenantId", t.name, p."planId", p.months, p."amountCents", p.method, p."createdAt"
  FROM "SubPayment" p JOIN "Tenant" t ON t.id = p."tenantId" WHERE p.status = 'PENDING' ORDER BY p."createdAt"
$$;
REVOKE ALL ON FUNCTION admin_salons(), admin_pending_payments() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admin_salons(), admin_pending_payments() TO salondesk_app;
