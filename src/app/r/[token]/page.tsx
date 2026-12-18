import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { rateAction } from "@/app/_actions/feedback";
import { ratingPage } from "@/domain/feedback";
import { Button } from "@/ui/button";
import { TextArea } from "@/ui/fields";
import { LanguageSwitcher } from "@/ui/language-switcher";

export const metadata: Metadata = { robots: { index: false }, referrer: "no-referrer" };

export default async function RatePage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ failed?: string }> }) {
  const { token } = await params;
  const page = await ratingPage(token);
  if (!page) notFound();
  const t = await getTranslations("feedback");
  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 px-4 py-8">
      <p className="text-center text-xl font-bold">{page.salon}</p>
      {page.given ? (
        <p role="status" className="text-center text-lg">{t("thanks")}</p>
      ) : (
        <form action={rateAction.bind(null, token)} className="flex flex-col gap-4">
          <fieldset>
            <legend className="mb-2 w-full text-center text-2xl font-semibold">{t("question")}</legend>
            <div className="grid grid-cols-5 gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <label key={n} className="flex min-h-14 cursor-pointer flex-col items-center justify-center rounded-xl border has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:outline-2">
                  <input type="radio" name="rating" value={n} required className="sr-only" aria-label={t("stars", { n })} />
                  <span aria-hidden className="text-lg font-semibold">{n}★</span>
                </label>
              ))}
            </div>
          </fieldset>
          <TextArea label={t("comment")} name="comment" maxLength={1000} />
          {(await searchParams).failed && <p role="alert" className="text-destructive">{t("failed")}</p>}
          <Button type="submit" size="lg">{t("send")}</Button>
        </form>
      )}
      {page.reviewUrl && (
        <Button asChild variant="outline" size="lg"><a href={page.reviewUrl} target="_blank" rel="noreferrer">{t("google")}</a></Button>
      )}
      <LanguageSwitcher />
    </main>
  );
}
