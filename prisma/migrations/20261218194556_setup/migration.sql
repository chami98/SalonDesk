-- AlterTable
ALTER TABLE "Tenant" ADD COLUMN     "phone" TEXT,
ADD COLUMN     "qrSharedAt" TIMESTAMPTZ;

-- CreateTable
CREATE TABLE "BranchHours" (
    "tenantId" UUID NOT NULL,
    "branchId" UUID NOT NULL,
    "weekday" INTEGER NOT NULL,
    "openMin" INTEGER NOT NULL,
    "closeMin" INTEGER NOT NULL,

    CONSTRAINT "BranchHours_pkey" PRIMARY KEY ("branchId","weekday")
);

-- CreateTable
CREATE TABLE "JobTitle" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "JobTitle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StaffProfile" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "email" TEXT,
    "role" "Role" NOT NULL DEFAULT 'STYLIST',
    "jobTitleId" UUID,
    "membershipId" UUID,
    "bookable" BOOLEAN NOT NULL DEFAULT true,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "invitedAt" TIMESTAMPTZ,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StaffProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StaffBranch" (
    "tenantId" UUID NOT NULL,
    "staffId" UUID NOT NULL,
    "branchId" UUID NOT NULL,

    CONSTRAINT "StaffBranch_pkey" PRIMARY KEY ("staffId","branchId")
);

-- CreateTable
CREATE TABLE "WorkingDay" (
    "tenantId" UUID NOT NULL,
    "staffId" UUID NOT NULL,
    "branchId" UUID NOT NULL,
    "weekday" INTEGER NOT NULL,
    "startMin" INTEGER NOT NULL,
    "endMin" INTEGER NOT NULL,

    CONSTRAINT "WorkingDay_pkey" PRIMARY KEY ("staffId","weekday")
);

-- CreateTable
CREATE TABLE "Leave" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "staffId" UUID NOT NULL,
    "fromDate" DATE NOT NULL,
    "toDate" DATE NOT NULL,
    "note" TEXT,

    CONSTRAINT "Leave_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ServiceCategory" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "nameEn" TEXT NOT NULL,
    "nameSi" TEXT,
    "nameTa" TEXT,
    "sortOrder" INTEGER NOT NULL,

    CONSTRAINT "ServiceCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Service" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "categoryId" UUID NOT NULL,
    "nameEn" TEXT NOT NULL,
    "nameSi" TEXT,
    "nameTa" TEXT,
    "durationMin" INTEGER NOT NULL,
    "processingMin" INTEGER NOT NULL DEFAULT 0,
    "finishMin" INTEGER NOT NULL DEFAULT 0,
    "bufferMin" INTEGER NOT NULL DEFAULT 0,
    "priceCents" BIGINT NOT NULL,
    "priceFrom" BOOLEAN NOT NULL DEFAULT false,
    "hidden" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL,

    CONSTRAINT "Service_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StaffService" (
    "tenantId" UUID NOT NULL,
    "staffId" UUID NOT NULL,
    "serviceId" UUID NOT NULL,
    "offered" BOOLEAN NOT NULL DEFAULT true,
    "priceCents" BIGINT,
    "durationMin" INTEGER,

    CONSTRAINT "StaffService_pkey" PRIMARY KEY ("staffId","serviceId")
);

-- CreateIndex
CREATE UNIQUE INDEX "JobTitle_tenantId_id_key" ON "JobTitle"("tenantId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "JobTitle_tenantId_name_key" ON "JobTitle"("tenantId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "StaffProfile_tenantId_id_key" ON "StaffProfile"("tenantId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "StaffProfile_tenantId_phone_key" ON "StaffProfile"("tenantId", "phone");

-- CreateIndex
CREATE UNIQUE INDEX "StaffProfile_tenantId_email_key" ON "StaffProfile"("tenantId", "email");

-- CreateIndex
CREATE UNIQUE INDEX "StaffProfile_tenantId_membershipId_key" ON "StaffProfile"("tenantId", "membershipId");

-- CreateIndex
CREATE UNIQUE INDEX "ServiceCategory_tenantId_id_key" ON "ServiceCategory"("tenantId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Service_tenantId_id_key" ON "Service"("tenantId", "id");

-- AddForeignKey
ALTER TABLE "BranchHours" ADD CONSTRAINT "BranchHours_tenantId_branchId_fkey" FOREIGN KEY ("tenantId", "branchId") REFERENCES "Branch"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobTitle" ADD CONSTRAINT "JobTitle_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffProfile" ADD CONSTRAINT "StaffProfile_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffProfile" ADD CONSTRAINT "StaffProfile_tenantId_jobTitleId_fkey" FOREIGN KEY ("tenantId", "jobTitleId") REFERENCES "JobTitle"("tenantId", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffProfile" ADD CONSTRAINT "StaffProfile_tenantId_membershipId_fkey" FOREIGN KEY ("tenantId", "membershipId") REFERENCES "Membership"("tenantId", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffBranch" ADD CONSTRAINT "StaffBranch_tenantId_staffId_fkey" FOREIGN KEY ("tenantId", "staffId") REFERENCES "StaffProfile"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffBranch" ADD CONSTRAINT "StaffBranch_tenantId_branchId_fkey" FOREIGN KEY ("tenantId", "branchId") REFERENCES "Branch"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkingDay" ADD CONSTRAINT "WorkingDay_staffId_branchId_fkey" FOREIGN KEY ("staffId", "branchId") REFERENCES "StaffBranch"("staffId", "branchId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Leave" ADD CONSTRAINT "Leave_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Leave" ADD CONSTRAINT "Leave_tenantId_staffId_fkey" FOREIGN KEY ("tenantId", "staffId") REFERENCES "StaffProfile"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServiceCategory" ADD CONSTRAINT "ServiceCategory_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Service" ADD CONSTRAINT "Service_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Service" ADD CONSTRAINT "Service_tenantId_categoryId_fkey" FOREIGN KEY ("tenantId", "categoryId") REFERENCES "ServiceCategory"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffService" ADD CONSTRAINT "StaffService_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffService" ADD CONSTRAINT "StaffService_tenantId_staffId_fkey" FOREIGN KEY ("tenantId", "staffId") REFERENCES "StaffProfile"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffService" ADD CONSTRAINT "StaffService_tenantId_serviceId_fkey" FOREIGN KEY ("tenantId", "serviceId") REFERENCES "Service"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ---------- Value checks ----------
ALTER TABLE "BranchHours" ADD CHECK (weekday BETWEEN 0 AND 6 AND "openMin" >= 0 AND "closeMin" <= 1440 AND "openMin" < "closeMin");
ALTER TABLE "WorkingDay" ADD CHECK (weekday BETWEEN 0 AND 6 AND "startMin" >= 0 AND "endMin" <= 1440 AND "startMin" < "endMin");
ALTER TABLE "Leave" ADD CHECK ("toDate" >= "fromDate");
ALTER TABLE "Service" ADD CHECK ("durationMin" BETWEEN 5 AND 720 AND "processingMin" BETWEEN 0 AND 720
  AND "finishMin" BETWEEN 0 AND 720 AND "bufferMin" BETWEEN 0 AND 240 AND "priceCents" >= 0);
ALTER TABLE "StaffService" ADD CHECK (("priceCents" IS NULL OR "priceCents" >= 0)
  AND ("durationMin" IS NULL OR "durationMin" BETWEEN 5 AND 720));

-- ---------- Row-level security ----------
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['JobTitle','StaffProfile','Leave','ServiceCategory','Service','StaffService'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY tenant_scope ON %I USING ("tenantId" = app_tenant_id()) WITH CHECK ("tenantId" = app_tenant_id())', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['BranchHours','StaffBranch','WorkingDay'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY branch_scope ON %I
      USING ("tenantId" = app_tenant_id() AND app_branch_allowed("branchId"))
      WITH CHECK ("tenantId" = app_tenant_id() AND app_branch_allowed("branchId"))', t);
  END LOOP;
END $$;

-- ---------- Narrow paths that cross the tenant boundary ----------
-- Invitations addressed to the signed-in user's verified phone or email.
CREATE FUNCTION pending_invites() RETURNS TABLE (staff_id uuid, salon_name text, role "Role")
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT s.id, t.name, s.role
  FROM "User" u
  JOIN "StaffProfile" s ON s.active AND s."membershipId" IS NULL AND s."invitedAt" IS NOT NULL
    AND ((u."emailVerified" AND s.email = lower(u.email))
      OR (u."phoneNumberVerified" AND s.phone = u."phoneNumber"))
  JOIN "Tenant" t ON t.id = s."tenantId"
  WHERE u.id = app_user_id()
$$;

CREATE FUNCTION accept_invite(p_staff uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_user uuid := app_user_id();
  v_staff "StaffProfile"%ROWTYPE;
  v_membership uuid := gen_random_uuid();
BEGIN
  IF v_user IS NULL THEN RETURN NULL; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(v_user::text, 0));
  IF NOT EXISTS (SELECT 1 FROM pending_invites() i WHERE i.staff_id = p_staff) THEN RETURN NULL; END IF;
  IF EXISTS (SELECT 1 FROM "Membership" m WHERE m."userId" = v_user AND m.active) THEN RETURN NULL; END IF;
  SELECT * INTO v_staff FROM "StaffProfile" WHERE id = p_staff AND "membershipId" IS NULL FOR UPDATE;
  IF NOT FOUND THEN RETURN NULL; END IF;

  INSERT INTO "Membership" (id, "tenantId", "userId", role, active, "updatedAt")
  VALUES (v_membership, v_staff."tenantId", v_user, v_staff.role, true, now())
  ON CONFLICT ("tenantId", "userId") DO UPDATE SET role = excluded.role, active = true, "updatedAt" = now()
  RETURNING id INTO v_membership;
  DELETE FROM "MembershipBranch" WHERE "membershipId" = v_membership;
  INSERT INTO "MembershipBranch" ("tenantId", "membershipId", "branchId")
    SELECT "tenantId", v_membership, "branchId" FROM "StaffBranch" WHERE "staffId" = p_staff;
  UPDATE "StaffProfile" SET "membershipId" = v_membership WHERE id = p_staff;
  UPDATE "User" SET name = v_staff.name WHERE id = v_user AND name = '';
  INSERT INTO "AuditLog" (id, "tenantId", "actorUserId", action, entity, "entityId", data)
  VALUES (gen_random_uuid(), v_staff."tenantId", v_user, 'staff.invite_accepted', 'StaffProfile', p_staff::text,
          jsonb_build_object('role', v_staff.role));
  RETURN v_staff."tenantId";
END $$;

-- Only what a public salon page shows.
CREATE FUNCTION public_salon(p_slug text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'name', t.name,
    'phone', t.phone,
    'branches', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', b.id, 'name', b.name, 'city', b.city,
        'address', b.address, 'phone', b.phone, 'mapUrl', b."mapUrl") ORDER BY b."createdAt")
      FROM "Branch" b WHERE b."tenantId" = t.id AND b.active), '[]'::jsonb))
  FROM "Tenant" t WHERE t.slug = p_slug
$$;

REVOKE ALL ON FUNCTION pending_invites(), accept_invite(uuid), public_salon(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION pending_invites(), accept_invite(uuid), public_salon(text) TO salondesk_app;

-- ---------- Backfill salons created before this migration ----------
INSERT INTO "BranchHours" ("tenantId", "branchId", weekday, "openMin", "closeMin")
  SELECT b."tenantId", b.id, d, 540, 1140 FROM "Branch" b CROSS JOIN generate_series(0, 6) d;
INSERT INTO "StaffProfile" (id, "tenantId", name, role, "membershipId", bookable)
  SELECT gen_random_uuid(), m."tenantId", coalesce(nullif(u.name, ''), 'Staff'), m.role, m.id, m.role IN ('OWNER', 'STYLIST')
  FROM "Membership" m JOIN "User" u ON u.id = m."userId";
INSERT INTO "StaffBranch" ("tenantId", "staffId", "branchId")
  SELECT s."tenantId", s.id, b.id
  FROM "StaffProfile" s JOIN "Membership" m ON m.id = s."membershipId" JOIN "Branch" b ON b."tenantId" = s."tenantId"
  WHERE m.role = 'OWNER' OR EXISTS (SELECT 1 FROM "MembershipBranch" mb WHERE mb."membershipId" = m.id AND mb."branchId" = b.id);
