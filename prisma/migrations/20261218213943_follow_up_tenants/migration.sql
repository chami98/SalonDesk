-- This is an empty migration.-- Salons with a daily job to do, so the sender does not visit every salon.
CREATE FUNCTION follow_up_tenants(today date) RETURNS TABLE (id uuid, name text, slug text, owner_phone text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT t.id, t.name, t.slug,
    (SELECT u."phoneNumber" FROM "Membership" m JOIN "User" u ON u.id = m."userId"
      WHERE m."tenantId" = t.id AND m.role = 'OWNER' AND m.active ORDER BY m."createdAt" LIMIT 1)
  FROM "FollowUpSettings" f JOIN "Tenant" t ON t.id = f."tenantId"
  WHERE ((f.birthday OR f."rebookAfterDays" > 0) AND (f."nudgedOn" IS NULL OR f."nudgedOn" < today))
     OR (f."dailySummary" AND (f."summarySentOn" IS NULL OR f."summarySentOn" < today))
$$;
REVOKE ALL ON FUNCTION follow_up_tenants(date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION follow_up_tenants(date) TO salondesk_app;
