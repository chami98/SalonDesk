-- AlterTable
ALTER TABLE "Customer" ADD COLUMN     "allergies" TEXT,
ADD COLUMN     "photoConsentAt" TIMESTAMPTZ,
ADD COLUMN     "preferences" TEXT;

-- CreateTable
CREATE TABLE "ColourFormula" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "customerId" UUID NOT NULL,
    "date" DATE NOT NULL,
    "formula" TEXT NOT NULL,
    "createdBy" UUID NOT NULL,

    CONSTRAINT "ColourFormula_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerPhoto" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "customerId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "takenAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomerPhoto_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ColourFormula_customerId_idx" ON "ColourFormula"("customerId");

-- CreateIndex
CREATE INDEX "CustomerPhoto_customerId_idx" ON "CustomerPhoto"("customerId");

-- AddForeignKey
ALTER TABLE "ColourFormula" ADD CONSTRAINT "ColourFormula_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ColourFormula" ADD CONSTRAINT "ColourFormula_tenantId_customerId_fkey" FOREIGN KEY ("tenantId", "customerId") REFERENCES "Customer"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerPhoto" ADD CONSTRAINT "CustomerPhoto_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerPhoto" ADD CONSTRAINT "CustomerPhoto_tenantId_customerId_fkey" FOREIGN KEY ("tenantId", "customerId") REFERENCES "Customer"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "CustomerPhoto" ADD CHECK (kind IN ('before', 'after'));
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['ColourFormula','CustomerPhoto'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY tenant_scope ON %I USING ("tenantId" = app_tenant_id()) WITH CHECK ("tenantId" = app_tenant_id())', t);
  END LOOP;
END $$;
