-- CreateTable
CREATE TABLE "MessagingSettings" (
    "tenantId" UUID NOT NULL,
    "provider" TEXT,
    "senderId" TEXT,
    "secret" TEXT,
    "connectedAt" TIMESTAMPTZ,
    "language" TEXT NOT NULL DEFAULT 'en',
    "reminderHours" INTEGER NOT NULL DEFAULT 24,
    "centsPerSegment" INTEGER NOT NULL DEFAULT 100,

    CONSTRAINT "MessagingSettings_pkey" PRIMARY KEY ("tenantId")
);

-- CreateTable
CREATE TABLE "MessageTemplate" (
    "tenantId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "language" TEXT NOT NULL,
    "body" TEXT NOT NULL,

    CONSTRAINT "MessageTemplate_pkey" PRIMARY KEY ("tenantId","kind","language")
);

-- CreateTable
CREATE TABLE "MessageLog" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "recipient" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "segments" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "via" TEXT,
    "error" TEXT,
    "sendAfter" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" TIMESTAMPTZ,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MessageLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MessageLog_tenantId_createdAt_idx" ON "MessageLog"("tenantId", "createdAt");

-- CreateIndex
CREATE INDEX "MessageLog_status_sendAfter_idx" ON "MessageLog"("status", "sendAfter");

-- AddForeignKey
ALTER TABLE "MessagingSettings" ADD CONSTRAINT "MessagingSettings_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MessageTemplate" ADD CONSTRAINT "MessageTemplate_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MessageLog" ADD CONSTRAINT "MessageLog_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "MessagingSettings" ADD CHECK ("reminderHours" BETWEEN 0 AND 168 AND "centsPerSegment" >= 0);
ALTER TABLE "MessageLog" ADD CHECK (status IN ('QUEUED', 'SENDING', 'SENT', 'FAILED'));

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['MessagingSettings','MessageTemplate','MessageLog'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY tenant_scope ON %I USING ("tenantId" = app_tenant_id()) WITH CHECK ("tenantId" = app_tenant_id())', t);
  END LOOP;
END $$;
REVOKE DELETE ON "MessageLog" FROM salondesk_app;

-- The background sender has no signed-in user. These return ids only; the work
-- itself then runs inside each salon's own scope.
CREATE FUNCTION due_messages() RETURNS TABLE (id uuid, tenant_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT m.id, m."tenantId" FROM "MessageLog" m
  WHERE m.status = 'QUEUED' AND m."sendAfter" <= now() ORDER BY m."sendAfter" LIMIT 100
$$;
CREATE FUNCTION reminder_tenants() RETURNS TABLE (tenant_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT DISTINCT b."tenantId" FROM "Booking" b
  LEFT JOIN "MessagingSettings" s ON s."tenantId" = b."tenantId"
  WHERE b.status IN ('BOOKED', 'CONFIRMED') AND b."remindedAt" IS NULL AND b."startsAt" > now()
    AND b."startsAt" <= now() + make_interval(hours => coalesce(s."reminderHours", 24))
$$;
-- The caller checks the signed token before calling this.
CREATE FUNCTION opt_out(customer uuid) RETURNS text
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE "Customer" c SET "optedOutAt" = now() FROM "Tenant" t
  WHERE c.id = customer AND t.id = c."tenantId" RETURNING t.name
$$;
REVOKE ALL ON FUNCTION due_messages(), reminder_tenants(), opt_out(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION due_messages(), reminder_tenants(), opt_out(uuid) TO salondesk_app;
