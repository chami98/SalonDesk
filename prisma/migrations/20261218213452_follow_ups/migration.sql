-- AlterTable
ALTER TABLE "Customer" ADD COLUMN     "birthday" TEXT,
ADD COLUMN     "nudgedOn" DATE;

-- CreateTable
CREATE TABLE "FollowUpSettings" (
    "tenantId" UUID NOT NULL,
    "askRating" BOOLEAN NOT NULL DEFAULT false,
    "googleReviewUrl" TEXT,
    "rebookAfterDays" INTEGER NOT NULL DEFAULT 0,
    "birthday" BOOLEAN NOT NULL DEFAULT false,
    "dailySummary" BOOLEAN NOT NULL DEFAULT false,
    "nudgedOn" DATE,
    "summarySentOn" DATE,

    CONSTRAINT "FollowUpSettings_pkey" PRIMARY KEY ("tenantId")
);

-- CreateTable
CREATE TABLE "Feedback" (
    "billId" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "branchId" UUID NOT NULL,
    "rating" INTEGER NOT NULL,
    "comment" TEXT NOT NULL DEFAULT '',
    "handledAt" TIMESTAMPTZ,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Feedback_pkey" PRIMARY KEY ("billId")
);

-- CreateIndex
CREATE INDEX "Feedback_tenantId_createdAt_idx" ON "Feedback"("tenantId", "createdAt");

-- AddForeignKey
ALTER TABLE "FollowUpSettings" ADD CONSTRAINT "FollowUpSettings_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Feedback" ADD CONSTRAINT "Feedback_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Feedback" ADD CHECK (rating BETWEEN 1 AND 5);
ALTER TABLE "FollowUpSettings" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON "FollowUpSettings" USING ("tenantId" = app_tenant_id()) WITH CHECK ("tenantId" = app_tenant_id());
ALTER TABLE "Feedback" ENABLE ROW LEVEL SECURITY;
CREATE POLICY branch_scope ON "Feedback"
  USING ("tenantId" = app_tenant_id() AND app_branch_allowed("branchId"))
  WITH CHECK ("tenantId" = app_tenant_id() AND app_branch_allowed("branchId"));
