import { CheckCircle2, Circle } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { TenantContext } from "@/db";
import { progress, steps } from "@/domain/onboarding";
import { Section } from "@/ui/fields";

export async function Checklist({ ctx }: { ctx: TenantContext }) {
  const done = await progress(ctx);
  const count = steps.filter((s) => done[s]).length;
  if (count === steps.length) return null;
  const t = await getTranslations("setup");
  return (
    <Section title={t("checklist", { done: count, total: steps.length })}>
      <ul>
        {steps.map((s) => (
          <li key={s}>
            <Link href={`/setup/${s}`} className="flex min-h-12 items-center gap-3">
              {done[s] ? <CheckCircle2 className="size-5 text-primary" aria-label={t("isDone")} /> : <Circle className="size-5 text-muted-foreground" aria-label={t("notDone")} />}
              <span className={done[s] ? "text-muted-foreground" : "font-medium"}>{t(s)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  );
}
