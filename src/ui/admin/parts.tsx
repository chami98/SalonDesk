import Link from "next/link";
import { useTranslations } from "next-intl";
import type { AdminSalon } from "@/domain/admin";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Badge, type Tone } from "@/ui/badge";
import { cardClass } from "@/ui/card";

export function PageHead({ title, hint, children }: { title: string; hint?: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-3xl font-semibold break-words">{title}</h1>
        {hint && <p className="text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </div>
  );
}

export function Stat({ label, value, href, note }: { label: string; value: string | number; href?: string; note?: string }) {
  const body = (
    <>
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="text-2xl font-semibold tabular-nums">{value}</span>
      {note && <span className="text-sm text-muted-foreground">{note}</span>}
    </>
  );
  const box = cn(cardClass, "flex h-full flex-col p-4");
  return <li>{href ? <Link href={href} className={cn(box, "transition-colors hover:border-primary/40")}>{body}</Link> : <div className={box}>{body}</div>}</li>;
}

const tones: Record<AdminSalon["state"], Tone> = { active: "success", trial: "info", expired: "danger" };

/** Always words as well as colour. */
export function SalonBadges({ salon }: { salon: Pick<AdminSalon, "state" | "endingSoon" | "delete_requested"> }) {
  const t = useTranslations("admin");
  return (
    <span className="flex flex-wrap gap-1">
      <Badge tone={tones[salon.state]}>{t(`state.${salon.state}`)}</Badge>
      {salon.endingSoon && <Badge tone="warning">{t("endingSoon")}</Badge>}
      {salon.delete_requested && <Badge tone="danger">{t("deletionAsked")}</Badge>}
    </span>
  );
}

export function SalonRow({ salon, plan }: { salon: AdminSalon; plan: string }) {
  const t = useTranslations("admin");
  return (
    <li>
      <Link href={`/admin/salons/${salon.id}`} className="grid min-h-16 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-3 transition-colors hover:bg-accent/60 lg:grid-cols-[minmax(0,2fr)_minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <span className="min-w-0">
          <span className="block truncate font-medium">{salon.name}</span>
          <span className="block truncate text-sm text-muted-foreground">/{salon.slug}</span>
        </span>
        <span className="justify-self-end lg:justify-self-start"><SalonBadges salon={salon} /></span>
        <span className="text-sm">{salon.state === "trial" ? t("trial") : plan}</span>
        <span className="text-right text-sm text-muted-foreground tabular-nums lg:text-left">{formatDate(salon.until)}</span>
      </Link>
    </li>
  );
}
