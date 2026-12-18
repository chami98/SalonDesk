-- CreateTable
CREATE TABLE "CommissionRule" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "staffId" UUID,
    "refId" UUID,
    "fromCents" BIGINT,
    "basisPoints" INTEGER NOT NULL,

    CONSTRAINT "CommissionRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StaffPay" (
    "staffId" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "basicCents" BIGINT NOT NULL DEFAULT 0,
    "allowanceCents" BIGINT NOT NULL DEFAULT 0,
    "epf" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "StaffPay_pkey" PRIMARY KEY ("staffId")
);

-- CreateTable
CREATE TABLE "PayrollSettings" (
    "tenantId" UUID NOT NULL,
    "epfEmployeeBp" INTEGER NOT NULL DEFAULT 800,
    "epfEmployerBp" INTEGER NOT NULL DEFAULT 1200,
    "etfEmployerBp" INTEGER NOT NULL DEFAULT 300,
    "epfOnCommission" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "PayrollSettings_pkey" PRIMARY KEY ("tenantId")
);

-- CreateTable
CREATE TABLE "Advance" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "staffId" UUID NOT NULL,
    "date" DATE NOT NULL,
    "amountCents" BIGINT NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "Advance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Expense" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "branchId" UUID NOT NULL,
    "date" DATE NOT NULL,
    "category" TEXT NOT NULL,
    "amountCents" BIGINT NOT NULL,
    "paidFrom" TEXT NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "createdBy" UUID NOT NULL,

    CONSTRAINT "Expense_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PettyTopUp" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "branchId" UUID NOT NULL,
    "date" DATE NOT NULL,
    "amountCents" BIGINT NOT NULL,
    "fromDrawer" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "PettyTopUp_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalaryRun" (
    "tenantId" UUID NOT NULL,
    "month" TEXT NOT NULL,
    "lines" JSONB NOT NULL,
    "finalisedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SalaryRun_pkey" PRIMARY KEY ("tenantId","month")
);

-- CreateIndex
CREATE INDEX "Expense_branchId_date_idx" ON "Expense"("branchId", "date");

-- AddForeignKey
ALTER TABLE "CommissionRule" ADD CONSTRAINT "CommissionRule_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffPay" ADD CONSTRAINT "StaffPay_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayrollSettings" ADD CONSTRAINT "PayrollSettings_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Advance" ADD CONSTRAINT "Advance_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PettyTopUp" ADD CONSTRAINT "PettyTopUp_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalaryRun" ADD CONSTRAINT "SalaryRun_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "CommissionRule" ADD CHECK (kind IN ('service', 'product') AND "basisPoints" BETWEEN 0 AND 10000);
ALTER TABLE "Expense" ADD CHECK ("amountCents" > 0 AND "paidFrom" IN ('drawer', 'petty', 'bank'));
ALTER TABLE "Advance" ADD CHECK ("amountCents" > 0);
ALTER TABLE "PettyTopUp" ADD CHECK ("amountCents" > 0);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['CommissionRule','StaffPay','PayrollSettings','Advance','SalaryRun'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY tenant_scope ON %I USING ("tenantId" = app_tenant_id()) WITH CHECK ("tenantId" = app_tenant_id())', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['Expense','PettyTopUp'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY branch_scope ON %I
      USING ("tenantId" = app_tenant_id() AND app_branch_allowed("branchId"))
      WITH CHECK ("tenantId" = app_tenant_id() AND app_branch_allowed("branchId"))', t);
  END LOOP;
END $$;
