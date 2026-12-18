-- CreateEnum
CREATE TYPE "BillStatus" AS ENUM ('PAID', 'PARTIAL', 'UNPAID', 'VOID');

-- CreateEnum
CREATE TYPE "PayMethod" AS ENUM ('CASH', 'CARD', 'BANK', 'QR');

-- AlterTable
ALTER TABLE "Tenant" ADD COLUMN     "receiptFooter" TEXT,
ADD COLUMN     "taxInclusive" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "Product" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "priceCents" BIGINT NOT NULL,
    "hidden" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Product_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaxRate" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "basisPoints" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "TaxRate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Printer" (
    "branchId" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "widthMm" INTEGER NOT NULL DEFAULT 58,
    "method" TEXT NOT NULL DEFAULT 'system',

    CONSTRAINT "Printer_pkey" PRIMARY KEY ("branchId")
);

-- CreateTable
CREATE TABLE "Device" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "seq" INTEGER NOT NULL,

    CONSTRAINT "Device_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Bill" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "branchId" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "customerId" UUID,
    "bookingId" UUID,
    "businessDate" DATE NOT NULL,
    "status" "BillStatus" NOT NULL,
    "subtotalCents" BIGINT NOT NULL,
    "discountCents" BIGINT NOT NULL,
    "taxCents" BIGINT NOT NULL,
    "taxInclusive" BOOLEAN NOT NULL,
    "tipCents" BIGINT NOT NULL,
    "totalCents" BIGINT NOT NULL,
    "paidCents" BIGINT NOT NULL,
    "refundedCents" BIGINT NOT NULL DEFAULT 0,
    "createdBy" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL,
    "voidReason" TEXT,
    "voidedAt" TIMESTAMPTZ,

    CONSTRAINT "Bill_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BillLine" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "branchId" UUID NOT NULL,
    "billId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "refId" UUID,
    "name" TEXT NOT NULL,
    "staffId" UUID,
    "qty" INTEGER NOT NULL,
    "unitCents" BIGINT NOT NULL,
    "discountCents" BIGINT NOT NULL DEFAULT 0,
    "totalCents" BIGINT NOT NULL,
    "sortOrder" INTEGER NOT NULL,

    CONSTRAINT "BillLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Payment" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "branchId" UUID NOT NULL,
    "billId" UUID NOT NULL,
    "method" "PayMethod" NOT NULL,
    "amountCents" BIGINT NOT NULL,
    "businessDate" DATE NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Refund" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "branchId" UUID NOT NULL,
    "billId" UUID NOT NULL,
    "method" "PayMethod" NOT NULL,
    "amountCents" BIGINT NOT NULL,
    "reason" TEXT NOT NULL,
    "businessDate" DATE NOT NULL,
    "createdBy" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Refund_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CashSession" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "branchId" UUID NOT NULL,
    "businessDate" DATE NOT NULL,
    "openingCents" BIGINT NOT NULL,
    "expectedCents" BIGINT NOT NULL,
    "countedCents" BIGINT NOT NULL,
    "note" TEXT,
    "closedBy" UUID NOT NULL,
    "closedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CashSession_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Device_tenantId_seq_key" ON "Device"("tenantId", "seq");

-- CreateIndex
CREATE INDEX "Bill_branchId_businessDate_idx" ON "Bill"("branchId", "businessDate");

-- CreateIndex
CREATE UNIQUE INDEX "Bill_tenantId_id_key" ON "Bill"("tenantId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Bill_tenantId_number_key" ON "Bill"("tenantId", "number");

-- CreateIndex
CREATE INDEX "Payment_branchId_businessDate_idx" ON "Payment"("branchId", "businessDate");

-- CreateIndex
CREATE UNIQUE INDEX "CashSession_branchId_businessDate_key" ON "CashSession"("branchId", "businessDate");

-- AddForeignKey
ALTER TABLE "Product" ADD CONSTRAINT "Product_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaxRate" ADD CONSTRAINT "TaxRate_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Printer" ADD CONSTRAINT "Printer_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Printer" ADD CONSTRAINT "Printer_tenantId_branchId_fkey" FOREIGN KEY ("tenantId", "branchId") REFERENCES "Branch"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Device" ADD CONSTRAINT "Device_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Bill" ADD CONSTRAINT "Bill_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Bill" ADD CONSTRAINT "Bill_tenantId_branchId_fkey" FOREIGN KEY ("tenantId", "branchId") REFERENCES "Branch"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Bill" ADD CONSTRAINT "Bill_tenantId_customerId_fkey" FOREIGN KEY ("tenantId", "customerId") REFERENCES "Customer"("tenantId", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillLine" ADD CONSTRAINT "BillLine_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillLine" ADD CONSTRAINT "BillLine_tenantId_billId_fkey" FOREIGN KEY ("tenantId", "billId") REFERENCES "Bill"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_tenantId_billId_fkey" FOREIGN KEY ("tenantId", "billId") REFERENCES "Bill"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Refund" ADD CONSTRAINT "Refund_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Refund" ADD CONSTRAINT "Refund_tenantId_billId_fkey" FOREIGN KEY ("tenantId", "billId") REFERENCES "Bill"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashSession" ADD CONSTRAINT "CashSession_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "TaxRate" ADD CHECK ("basisPoints" BETWEEN 0 AND 10000);
ALTER TABLE "Printer" ADD CHECK ("widthMm" IN (58, 80) AND method IN ('system', 'bluetooth', 'usb'));
ALTER TABLE "Bill" ADD CHECK ("totalCents" >= 0 AND "paidCents" >= 0 AND "tipCents" >= 0 AND "refundedCents" <= "paidCents");
ALTER TABLE "Payment" ADD CHECK ("amountCents" > 0);
ALTER TABLE "Refund" ADD CHECK ("amountCents" > 0);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['Product','TaxRate','Device'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY tenant_scope ON %I USING ("tenantId" = app_tenant_id()) WITH CHECK ("tenantId" = app_tenant_id())', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['Printer','Bill','BillLine','Payment','Refund','CashSession'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY branch_scope ON %I
      USING ("tenantId" = app_tenant_id() AND app_branch_allowed("branchId"))
      WITH CHECK ("tenantId" = app_tenant_id() AND app_branch_allowed("branchId"))', t);
  END LOOP;
END $$;
-- Money records are corrected by voiding or refunding, never by deleting.
REVOKE DELETE ON "Bill", "BillLine", "Payment", "Refund" FROM salondesk_app;
