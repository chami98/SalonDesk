-- DropForeignKey
ALTER TABLE "WorkingDay" DROP CONSTRAINT "WorkingDay_staffId_branchId_fkey";

-- CreateIndex
CREATE UNIQUE INDEX "StaffBranch_tenantId_staffId_branchId_key" ON "StaffBranch"("tenantId", "staffId", "branchId");

-- AddForeignKey
ALTER TABLE "WorkingDay" ADD CONSTRAINT "WorkingDay_tenantId_staffId_branchId_fkey" FOREIGN KEY ("tenantId", "staffId", "branchId") REFERENCES "StaffBranch"("tenantId", "staffId", "branchId") ON DELETE CASCADE ON UPDATE CASCADE;

