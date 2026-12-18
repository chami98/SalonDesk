-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "kind" TEXT NOT NULL DEFAULT 'retail',
ADD COLUMN     "lowAt" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "supplierId" UUID,
ADD COLUMN     "unit" TEXT NOT NULL DEFAULT 'item';

-- CreateTable
CREATE TABLE "Supplier" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "Supplier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockMove" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "branchId" UUID NOT NULL,
    "productId" UUID NOT NULL,
    "qty" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "expiresOn" DATE,
    "billId" UUID,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StockMove_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ServiceUsage" (
    "serviceId" UUID NOT NULL,
    "productId" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "qty" INTEGER NOT NULL,

    CONSTRAINT "ServiceUsage_pkey" PRIMARY KEY ("serviceId","productId")
);

-- CreateIndex
CREATE INDEX "StockMove_productId_branchId_idx" ON "StockMove"("productId", "branchId");

-- CreateIndex
CREATE INDEX "StockMove_billId_idx" ON "StockMove"("billId");

-- AddForeignKey
ALTER TABLE "Supplier" ADD CONSTRAINT "Supplier_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMove" ADD CONSTRAINT "StockMove_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServiceUsage" ADD CONSTRAINT "ServiceUsage_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Product" ADD CHECK (kind IN ('retail', 'backbar') AND "lowAt" >= 0);
ALTER TABLE "StockMove" ADD CHECK (qty <> 0 AND reason IN ('purchase', 'sale', 'use', 'adjust'));
ALTER TABLE "ServiceUsage" ADD CHECK (qty > 0);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['Supplier','ServiceUsage'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY tenant_scope ON %I USING ("tenantId" = app_tenant_id()) WITH CHECK ("tenantId" = app_tenant_id())', t);
  END LOOP;
END $$;
ALTER TABLE "StockMove" ENABLE ROW LEVEL SECURITY;
CREATE POLICY branch_scope ON "StockMove"
  USING ("tenantId" = app_tenant_id() AND app_branch_allowed("branchId"))
  WITH CHECK ("tenantId" = app_tenant_id() AND app_branch_allowed("branchId"));
REVOKE UPDATE, DELETE ON "StockMove" FROM salondesk_app;
