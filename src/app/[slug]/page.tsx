import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { findPublicSalon } from "@/domain/public";
import { LanguageSwitcher } from "@/ui/language-switcher";
import { SalonView } from "@/ui/public/salon-view";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ b?: string }> };
const load = cache(findPublicSalon);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const salon = await load((await params).slug);
  if (!salon) return {};
  const description = salon.page.tagline ?? salon.page.about?.slice(0, 160) ?? salon.branches.map((b) => b.city).filter(Boolean).join(", ");
  const image = salon.page.coverId ?? salon.page.logoId;
  return {
    title: salon.name,
    description,
    metadataBase: new URL(process.env.BETTER_AUTH_URL ?? "http://localhost:3100"),
    openGraph: { title: salon.name, description, type: "website", ...(image ? { images: [`/media/${image}`] } : {}) },
  };
}

export default async function SalonPage({ params, searchParams }: Props) {
  const salon = await load((await params).slug);
  if (!salon) notFound();
  return (
    <main>
      <SalonView salon={salon} branchId={(await searchParams).b} />
      <div className="py-4"><LanguageSwitcher /></div>
    </main>
  );
}
