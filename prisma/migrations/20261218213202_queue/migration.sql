-- CreateTable
CREATE TABLE "QueueEntry" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "branchId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "number" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "serviceId" UUID,
    "staffId" UUID,
    "status" TEXT NOT NULL DEFAULT 'waiting',
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "calledAt" TIMESTAMPTZ,

    CONSTRAINT "QueueEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "QueueEntry_branchId_kind_date_number_key" ON "QueueEntry"("branchId", "kind", "date", "number");

-- AddForeignKey
ALTER TABLE "QueueEntry" ADD CONSTRAINT "QueueEntry_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "QueueEntry" ADD CHECK (kind IN ('queue', 'waiting') AND status IN ('waiting', 'serving', 'done', 'left'));
ALTER TABLE "QueueEntry" ENABLE ROW LEVEL SECURITY;
CREATE POLICY branch_scope ON "QueueEntry"
  USING ("tenantId" = app_tenant_id() AND app_branch_allowed("branchId"))
  WITH CHECK ("tenantId" = app_tenant_id() AND app_branch_allowed("branchId"));
