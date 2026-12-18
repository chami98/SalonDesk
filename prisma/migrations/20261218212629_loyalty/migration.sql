-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "PayMethod" ADD VALUE 'VOUCHER';
ALTER TYPE "PayMethod" ADD VALUE 'POINTS';
ALTER TYPE "PayMethod" ADD VALUE 'PACKAGE';

-- AlterTable
ALTER TABLE "Customer" ADD COLUMN     "referredById" UUID;

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "refId" UUID;

-- CreateTable
CREATE TABLE "LoyaltySettings" (
    "tenantId" UUID NOT NULL,
    "pointsPer100" INTEGER NOT NULL DEFAULT 0,
    "pointValueCents" INTEGER NOT NULL DEFAULT 100,
    "referralPoints" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "LoyaltySettings_pkey" PRIMARY KEY ("tenantId")
);

-- CreateTable
CREATE TABLE "PointsEntry" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "customerId" UUID NOT NULL,
    "points" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "billId" UUID,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PointsEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Voucher" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "amountCents" BIGINT NOT NULL,
    "balanceCents" BIGINT NOT NULL,
    "expiresOn" DATE NOT NULL,
    "forName" TEXT NOT NULL DEFAULT '',
    "voidedAt" TIMESTAMPTZ,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Voucher_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PackagePlan" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "serviceId" UUID,
    "uses" INTEGER NOT NULL DEFAULT 0,
    "discountBp" INTEGER NOT NULL DEFAULT 0,
    "priceCents" BIGINT NOT NULL,
    "validDays" INTEGER NOT NULL,
    "hidden" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "PackagePlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerPackage" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "customerId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "serviceId" UUID,
    "usesLeft" INTEGER NOT NULL DEFAULT 0,
    "discountBp" INTEGER NOT NULL DEFAULT 0,
    "expiresOn" DATE NOT NULL,
    "voidedAt" TIMESTAMPTZ,

    CONSTRAINT "CustomerPackage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PrepaidSale" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "branchId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "refId" UUID NOT NULL,
    "label" TEXT NOT NULL,
    "amountCents" BIGINT NOT NULL,
    "method" "PayMethod" NOT NULL,
    "paidDate" DATE NOT NULL,
    "voidedAt" TIMESTAMPTZ,
    "createdBy" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PrepaidSale_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PointsEntry_customerId_idx" ON "PointsEntry"("customerId");

-- CreateIndex
CREATE INDEX "PointsEntry_billId_idx" ON "PointsEntry"("billId");

-- CreateIndex
CREATE UNIQUE INDEX "Voucher_tenantId_code_key" ON "Voucher"("tenantId", "code");

-- CreateIndex
CREATE INDEX "CustomerPackage_customerId_idx" ON "CustomerPackage"("customerId");

-- CreateIndex
CREATE INDEX "PrepaidSale_branchId_paidDate_idx" ON "PrepaidSale"("branchId", "paidDate");

-- AddForeignKey
ALTER TABLE "LoyaltySettings" ADD CONSTRAINT "LoyaltySettings_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PointsEntry" ADD CONSTRAINT "PointsEntry_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PointsEntry" ADD CONSTRAINT "PointsEntry_tenantId_customerId_fkey" FOREIGN KEY ("tenantId", "customerId") REFERENCES "Customer"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Voucher" ADD CONSTRAINT "Voucher_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PackagePlan" ADD CONSTRAINT "PackagePlan_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerPackage" ADD CONSTRAINT "CustomerPackage_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerPackage" ADD CONSTRAINT "CustomerPackage_tenantId_customerId_fkey" FOREIGN KEY ("tenantId", "customerId") REFERENCES "Customer"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrepaidSale" ADD CONSTRAINT "PrepaidSale_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Voucher" ADD CHECK ("balanceCents" >= 0 AND "balanceCents" <= "amountCents");
ALTER TABLE "PackagePlan" ADD CHECK (kind IN ('package', 'membership') AND "discountBp" BETWEEN 0 AND 10000);
ALTER TABLE "CustomerPackage" ADD CHECK ("usesLeft" >= 0);
ALTER TABLE "PointsEntry" ADD CHECK (reason IN ('earn', 'redeem', 'referral', 'reverse'));
ALTER TABLE "PrepaidSale" ADD CHECK (kind IN ('voucher', 'package', 'membership') AND "amountCents" >= 0);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['LoyaltySettings','PointsEntry','Voucher','PackagePlan','CustomerPackage'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY tenant_scope ON %I USING ("tenantId" = app_tenant_id()) WITH CHECK ("tenantId" = app_tenant_id())', t);
  END LOOP;
END $$;
ALTER TABLE "PrepaidSale" ENABLE ROW LEVEL SECURITY;
CREATE POLICY branch_scope ON "PrepaidSale"
  USING ("tenantId" = app_tenant_id() AND app_branch_allowed("branchId"))
  WITH CHECK ("tenantId" = app_tenant_id() AND app_branch_allowed("branchId"));
