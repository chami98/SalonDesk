-- CreateEnum
CREATE TYPE "EventKind" AS ENUM ('BRIDE', 'GROOM', 'HOMECOMING', 'ENGAGEMENT', 'OTHER');

-- CreateEnum
CREATE TYPE "EventStatus" AS ENUM ('QUOTE', 'CONFIRMED', 'DONE', 'CANCELLED');

-- DropForeignKey
ALTER TABLE "Deposit" DROP CONSTRAINT "Deposit_tenantId_bookingId_fkey";

-- AlterTable
ALTER TABLE "BusySegment" ADD COLUMN     "eventId" UUID,
ALTER COLUMN "bookingId" DROP NOT NULL;

-- CreateTable
CREATE TABLE "EventPackage" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "kind" "EventKind" NOT NULL,
    "name" TEXT NOT NULL,
    "includes" TEXT NOT NULL DEFAULT '',
    "priceCents" BIGINT NOT NULL,
    "durationMin" INTEGER NOT NULL DEFAULT 120,
    "hidden" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "EventPackage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Event" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "branchId" UUID NOT NULL,
    "customerId" UUID NOT NULL,
    "kind" "EventKind" NOT NULL,
    "status" "EventStatus" NOT NULL DEFAULT 'QUOTE',
    "date" DATE NOT NULL,
    "venue" TEXT NOT NULL DEFAULT '',
    "travelCents" BIGINT NOT NULL DEFAULT 0,
    "travelMin" INTEGER NOT NULL DEFAULT 0,
    "discountCents" BIGINT NOT NULL DEFAULT 0,
    "terms" TEXT NOT NULL DEFAULT '',
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventLine" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "branchId" UUID NOT NULL,
    "eventId" UUID NOT NULL,
    "person" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "qty" INTEGER NOT NULL DEFAULT 1,
    "unitCents" BIGINT NOT NULL,
    "staffId" UUID,
    "date" DATE NOT NULL,
    "startMin" INTEGER,
    "durationMin" INTEGER NOT NULL DEFAULT 60,
    "atVenue" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "EventLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventPayment" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "branchId" UUID NOT NULL,
    "eventId" UUID NOT NULL,
    "label" TEXT NOT NULL,
    "dueDate" DATE NOT NULL,
    "amountCents" BIGINT NOT NULL,
    "paidDate" DATE,
    "method" "PayMethod",

    CONSTRAINT "EventPayment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Event_branchId_date_idx" ON "Event"("branchId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "Event_tenantId_id_key" ON "Event"("tenantId", "id");

-- AddForeignKey
ALTER TABLE "EventPackage" ADD CONSTRAINT "EventPackage_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Event" ADD CONSTRAINT "Event_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventLine" ADD CONSTRAINT "EventLine_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventLine" ADD CONSTRAINT "EventLine_tenantId_eventId_fkey" FOREIGN KEY ("tenantId", "eventId") REFERENCES "Event"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventPayment" ADD CONSTRAINT "EventPayment_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventPayment" ADD CONSTRAINT "EventPayment_tenantId_eventId_fkey" FOREIGN KEY ("tenantId", "eventId") REFERENCES "Event"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "BusySegment" ADD CHECK (("bookingId" IS NULL) <> ("eventId" IS NULL));
ALTER TABLE "BusySegment" ADD FOREIGN KEY ("tenantId", "eventId") REFERENCES "Event"("tenantId", id) ON DELETE CASCADE;
ALTER TABLE "Event" ADD FOREIGN KEY ("tenantId", "branchId") REFERENCES "Branch"("tenantId", id);
ALTER TABLE "Event" ADD FOREIGN KEY ("tenantId", "customerId") REFERENCES "Customer"("tenantId", id);
ALTER TABLE "EventLine" ADD CHECK (qty > 0 AND "unitCents" >= 0 AND "durationMin" > 0);
ALTER TABLE "EventPayment" ADD CHECK ("amountCents" > 0);

ALTER TABLE "EventPackage" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON "EventPackage" USING ("tenantId" = app_tenant_id()) WITH CHECK ("tenantId" = app_tenant_id());
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['Event','EventLine','EventPayment'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY branch_scope ON %I
      USING ("tenantId" = app_tenant_id() AND app_branch_allowed("branchId"))
      WITH CHECK ("tenantId" = app_tenant_id() AND app_branch_allowed("branchId"))', t);
  END LOOP;
END $$;
