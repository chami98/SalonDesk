import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { brand } from "@/config/brand";
import { trialDays } from "@/domain/entitlements";
import { getSession } from "@/domain/session";
import { Landing } from "@/ui/landing/landing";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("landing");
  const title = t("metaTitle", { brand: brand.name });
  const description = t("metaDescription");
  return {
    title,
    description,
    metadataBase: new URL(process.env.BETTER_AUTH_URL ?? "http://localhost:3100"),
    alternates: { canonical: "/" },
    // TODO: add an Open Graph image (1200x630) for link previews.
    openGraph: { title, description, url: "/", siteName: brand.name, locale: "en_LK", type: "website" },
  };
}

/** Signed-in people go to their salon; everyone else sees what the app does. */
export default async function Home() {
  if (await getSession()) redirect("/today");
  return <Landing trialDays={trialDays()} />;
}
