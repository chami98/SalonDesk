import { getTranslations } from "next-intl/server";
import { optOutAction } from "@/app/_actions/messaging";
import { Button } from "@/ui/button";

export const metadata = { robots: { index: false } };

export default async function OptOutPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ done?: string; failed?: string }> }) {
  const { token } = await params;
  const { done, failed } = await searchParams;
  const t = await getTranslations();
  return (
    <main className="mx-auto flex max-w-sm flex-col gap-4 p-6 text-center">
      <h1 className="text-2xl font-semibold">{t("optOut.title")}</h1>
      {done ? (
        <p role="status">{t("optOut.done")}</p>
      ) : failed ? (
        <p role="alert">{t("errors.notFound")}</p>
      ) : (
        // Opening the link changes nothing; link scanners would unsubscribe people.
        <form action={optOutAction.bind(null, token)} className="flex flex-col gap-4">
          <p>{t("optOut.body")}</p>
          <Button type="submit">{t("optOut.button")}</Button>
        </form>
      )}
    </main>
  );
}
