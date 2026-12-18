-- CreateTable
CREATE TABLE "SalonPage" (
    "tenantId" UUID NOT NULL,
    "theme" TEXT NOT NULL DEFAULT 'classic',
    "accent" TEXT NOT NULL DEFAULT '#0f766e',
    "tagline" TEXT,
    "about" TEXT,
    "logoId" UUID,
    "coverId" UUID,
    "galleryIds" UUID[],
    "hidden" TEXT[],
    "instagram" TEXT,
    "facebook" TEXT,
    "tiktok" TEXT,
    "whatsapp" TEXT,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "SalonPage_pkey" PRIMARY KEY ("tenantId")
);

-- CreateTable
CREATE TABLE "MediaAsset" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "mime" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MediaAsset_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "SalonPage" ADD CONSTRAINT "SalonPage_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MediaAsset" ADD CONSTRAINT "MediaAsset_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['SalonPage','MediaAsset'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY tenant_scope ON %I USING ("tenantId" = app_tenant_id()) WITH CHECK ("tenantId" = app_tenant_id())', t);
  END LOOP;
END $$;

-- Lookups for visitors: each returns only the salon that the secret or address names.
CREATE FUNCTION salon_id_by_slug(p_slug text) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
  $$ SELECT id FROM "Tenant" WHERE slug = p_slug $$;

CREATE FUNCTION booking_by_token(p_hash text) RETURNS TABLE (tenant_id uuid, booking_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
  $$ SELECT "tenantId", id FROM "Booking" WHERE "tokenHash" = p_hash $$;

CREATE FUNCTION media_owner(p_id uuid) RETURNS TABLE (tenant_id uuid, mime text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
  $$ SELECT "tenantId", mime FROM "MediaAsset" WHERE id = p_id $$;

REVOKE ALL ON FUNCTION salon_id_by_slug(text), booking_by_token(text), media_owner(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION salon_id_by_slug(text), booking_by_token(text), media_owner(uuid) TO salondesk_app;
DROP FUNCTION public_salon(text);
