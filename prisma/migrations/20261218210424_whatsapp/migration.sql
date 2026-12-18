-- DropForeignKey
ALTER TABLE "BusySegment" DROP CONSTRAINT "BusySegment_tenantId_eventId_fkey";

-- DropForeignKey
ALTER TABLE "Event" DROP CONSTRAINT "Event_tenantId_branchId_fkey";

-- DropForeignKey
ALTER TABLE "Event" DROP CONSTRAINT "Event_tenantId_customerId_fkey";

-- AlterTable
ALTER TABLE "MessageLog" ADD COLUMN     "channel" TEXT NOT NULL DEFAULT 'sms',
ADD COLUMN     "params" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "MessagingSettings" ADD COLUMN     "waPhoneNumberId" TEXT,
ADD COLUMN     "waSecret" TEXT,
ADD COLUMN     "waTemplates" JSONB;
