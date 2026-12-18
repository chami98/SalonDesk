-- CreateTable
CREATE TABLE "SupportTicket" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "reply" TEXT,
    "repliedAt" TIMESTAMPTZ,
    "closedAt" TIMESTAMPTZ,
    "createdBy" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SupportTicket_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SupportTicket_tenantId_createdAt_idx" ON "SupportTicket"("tenantId", "createdAt");

-- AddForeignKey
ALTER TABLE "SupportTicket" ADD CONSTRAINT "SupportTicket_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SupportTicket" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON "SupportTicket" USING ("tenantId" = app_tenant_id()) WITH CHECK ("tenantId" = app_tenant_id());

CREATE FUNCTION admin_tickets() RETURNS TABLE (id uuid, tenant_id uuid, salon text, subject text, body text, reply text, created_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT s.id, s."tenantId", t.name, s.subject, s.body, s.reply, s."createdAt"
  FROM "SupportTicket" s JOIN "Tenant" t ON t.id = s."tenantId" WHERE s."closedAt" IS NULL ORDER BY s."createdAt" LIMIT 100
$$;
CREATE FUNCTION admin_recent_payments() RETURNS TABLE (id uuid, salon text, plan text, months int, amount bigint, method text, status text, decided_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.id, t.name, p."planId", p.months, p."amountCents", p.method, p.status::text, p."decidedAt"
  FROM "SubPayment" p JOIN "Tenant" t ON t.id = p."tenantId" WHERE p.status <> 'PENDING' ORDER BY p."decidedAt" DESC NULLS LAST LIMIT 30
$$;
REVOKE ALL ON FUNCTION admin_tickets(), admin_recent_payments() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admin_tickets(), admin_recent_payments() TO salondesk_app;
