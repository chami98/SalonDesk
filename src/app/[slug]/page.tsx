import { MapPin, Phone } from "lucide-react";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { findPublicSalon } from "@/domain/public";
import { Button } from "@/ui/button";
import { LanguageSwitcher } from "@/ui/language-switcher";

export default async function SalonPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const salon = /^[a-z0-9-]{1,60}$/.test(slug) ? await findPublicSalon(slug) : null;
  if (!salon) notFound();
  const t = await getTranslations("public");
  return (
    <main className="mx-auto flex max-w-lg flex-col gap-4 px-4 py-8">
      <h1 className="text-center text-3xl font-bold text-primary">{salon.name}</h1>
      {salon.branches.map((b) => (
        <section key={b.id} className="flex flex-col gap-2 rounded-xl border bg-card p-4">
          <h2 className="text-lg font-semibold">{b.name}</h2>
          <p className="text-muted-foreground">{[b.address, b.city].filter(Boolean).join(", ")}</p>
          <div className="flex flex-wrap gap-2">
            {(b.phone ?? salon.phone) && (
              <Button asChild variant="outline"><a href={`tel:${b.phone ?? salon.phone}`}><Phone aria-hidden />{t("call")}</a></Button>
            )}
            {b.mapUrl && (
              <Button asChild variant="outline"><a href={b.mapUrl} target="_blank" rel="noreferrer"><MapPin aria-hidden />{t("directions")}</a></Button>
            )}
          </div>
        </section>
      ))}
      <LanguageSwitcher />
    </main>
  );
}
