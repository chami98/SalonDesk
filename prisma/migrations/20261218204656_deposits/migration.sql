-- AlterEnum
ALTER TYPE "PayMethod" ADD VALUE 'DEPOSIT';

-- DropForeignKey
ALTER TABLE "Closure" DROP CONSTRAINT "Closure_tenantId_branchId_fkey";

-- AlterTable
ALTER TABLE "Service" ADD COLUMN     "depositCents" BIGINT NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "PaymentSettings" (
    "tenantId" UUID NOT NULL,
    "noShowThreshold" INTEGER NOT NULL DEFAULT 0,
    "noShowDepositCents" BIGINT NOT NULL DEFAULT 0,
    "holdHours" INTEGER NOT NULL DEFAULT 24,
    "bankDetails" TEXT,
    "qrImageId" UUID,
    "payhereMerchantId" TEXT,
    "payhereSecret" TEXT,
    "payhereSandbox" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "PaymentSettings_pkey" PRIMARY KEY ("tenantId")
);

-- CreateTable
CREATE TABLE "Deposit" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "branchId" UUID NOT NULL,
    "bookingId" UUID NOT NULL,
    "amountCents" BIGINT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'REQUESTED',
    "method" TEXT,
    "slipMime" TEXT,
    "gatewayRef" TEXT,
    "expiresAt" TIMESTAMPTZ,
    "paidDate" DATE,
    "refundedDate" DATE,
    "appliedBillId" UUID,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Deposit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Deposit_status_idx" ON "Deposit"("status");

-- CreateIndex
CREATE UNIQUE INDEX "Deposit_tenantId_bookingId_key" ON "Deposit"("tenantId", "bookingId");

-- AddForeignKey
ALTER TABLE "PaymentSettings" ADD CONSTRAINT "PaymentSettings_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Deposit" ADD CONSTRAINT "Deposit_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Deposit" ADD CHECK ("amountCents" > 0 AND status IN ('REQUESTED', 'SUBMITTED', 'PAID', 'REJECTED', 'REFUNDED'));
ALTER TABLE "Deposit" ADD FOREIGN KEY ("tenantId", "bookingId") REFERENCES "Booking"("tenantId", id) ON DELETE CASCADE;
ALTER TABLE "Service" ADD CHECK ("depositCents" >= 0);

ALTER TABLE "PaymentSettings" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON "PaymentSettings" USING ("tenantId" = app_tenant_id()) WITH CHECK ("tenantId" = app_tenant_id());
ALTER TABLE "Deposit" ENABLE ROW LEVEL SECURITY;
CREATE POLICY branch_scope ON "Deposit"
  USING ("tenantId" = app_tenant_id() AND app_branch_allowed("branchId"))
  WITH CHECK ("tenantId" = app_tenant_id() AND app_branch_allowed("branchId"));
REVOKE DELETE ON "Deposit" FROM salondesk_app;

-- Used by the payment notification and the sender, which have no signed-in user.
CREATE FUNCTION deposit_owner(p_id uuid) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT "tenantId" FROM "Deposit" WHERE id = p_id $$;
CREATE FUNCTION subpayment_owner(p_id uuid) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT "tenantId" FROM "SubPayment" WHERE id = p_id $$;
CREATE FUNCTION expired_deposits() RETURNS TABLE (tenant_id uuid, deposit_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT d."tenantId", d.id FROM "Deposit" d JOIN "Booking" b ON b.id = d."bookingId"
  WHERE d.status IN ('REQUESTED', 'REJECTED') AND d."expiresAt" < now() AND b.status = 'BOOKED'
$$;
REVOKE ALL ON FUNCTION deposit_owner(uuid), subpayment_owner(uuid), expired_deposits() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION deposit_owner(uuid), subpayment_owner(uuid), expired_deposits() TO salondesk_app;
