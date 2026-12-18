import { getTranslations } from "next-intl/server";
import QRCode from "qrcode";
import { db, type TenantContext } from "@/db";
import { Section } from "@/ui/fields";
import { QrActions } from "./qr-actions";

export async function QrPanel({ ctx }: { ctx: TenantContext }) {
  const t = await getTranslations("qr");
  const { tenant, branches } = await db.forContext(ctx, async (tx) => ({
    tenant: await tx.tenant.findUniqueOrThrow({ where: { id: ctx.tenantId } }),
    branches: await tx.branch.findMany({ where: { active: true }, orderBy: { createdAt: "asc" } }),
  }));
  const base = `${process.env.BETTER_AUTH_URL}/${tenant.slug}`;
  const codes = await Promise.all(
    branches.map(async (b) => {
      const url = branches.length > 1 ? `${base}?b=${b.id}` : base;
      return { id: b.id, name: b.name, url, png: await QRCode.toDataURL(url, { width: 960, margin: 2 }) };
    }),
  );
  return (
    <div className="flex flex-col gap-4">
      <p className="text-muted-foreground print:hidden">{t("hint")}</p>
      {codes.map((c) => (
        <Section key={c.id} title={branches.length > 1 ? `${tenant.name} · ${c.name}` : tenant.name}>
          {/* eslint-disable-next-line @next/next/no-img-element -- a generated data URL */}
          <img src={c.png} alt={t("alt", { name: c.name })} className="mx-auto w-full max-w-64 rounded-md bg-white" />
          <p className="break-all text-center text-sm">{c.url}</p>
          <QrActions url={c.url} png={c.png} fileName={`qr-${tenant.slug}-${c.name}.png`} poster={`/poster?b=${c.id}`} />
        </Section>
      ))}
    </div>
  );
}
