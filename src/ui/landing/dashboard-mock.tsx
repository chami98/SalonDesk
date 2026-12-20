import { ReceiptText, UserPlus } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { formatLkr } from "@/domain/money";
import { cn } from "@/lib/utils";
import { Avatar } from "@/ui/avatar";
import { buttonVariants } from "@/ui/button";
import { cardClass } from "@/ui/card";
import { StatusPill } from "@/ui/status";

const APPOINTMENTS = [
  { time: "09:30", n: 1, status: "DONE" },
  { time: "11:00", n: 2, status: "ARRIVED" },
  { time: "14:15", n: 3, status: "CONFIRMED" },
] as const;

/** A picture of the Today screen made from the app's own parts. Nothing in it can be pressed. */
export async function DashboardMock() {
  const t = await getTranslations();
  const fakeButton = cn(buttonVariants({ variant: "outline" }), "px-2 text-sm");
  return (
    <figure className="mx-auto flex w-full max-w-md min-w-0 flex-col gap-2">
      <div role="img" aria-label={t("landing.mock.alt")}>
        <div aria-hidden className="pointer-events-none flex flex-col gap-3 rounded-xl border bg-background p-3 shadow-overlay select-none sm:p-4">
          <p className="font-display text-2xl font-semibold">{t("nav.today")}</p>
          <div className="grid grid-cols-2 gap-2">
            <span className={cn(buttonVariants(), "px-2 text-sm")}><UserPlus />{t("booking.walkIn")}</span>
            <span className={fakeButton}><ReceiptText />{t("today.newBill")}</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className={cn(cardClass, "border-primary/30 bg-primary/8 p-3")}>
              <p className="text-sm text-muted-foreground">{t("today.takings")}</p>
              <p className="text-2xl font-semibold tabular-nums">{formatLkr(1_250_000n)}</p>
            </div>
            <div className={cn(cardClass, "p-3")}>
              <p className="text-sm text-muted-foreground">{t("today.weekBooked")}</p>
              <p className="text-2xl font-semibold tabular-nums">24</p>
            </div>
          </div>
          <div className={cn(cardClass, "p-3")}>
            <p className="font-semibold">{t("today.appointments")}</p>
            <ul className="divide-y">
              {APPOINTMENTS.map(({ time, n, status }) => {
                const name = t(`landing.mock.customer${n}`);
                return (
                  <li key={time} className="flex min-h-16 items-center gap-3">
                    <span className="w-12 shrink-0 font-semibold tabular-nums">{time}</span>
                    <Avatar name={name} className="max-sm:hidden" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{name}</span>
                      <span className="block truncate text-sm text-muted-foreground">{t(`landing.mock.service${n}`)}</span>
                    </span>
                    <StatusPill status={status} />
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>
      <figcaption className="text-center text-sm text-muted-foreground">{t("landing.mock.caption")}</figcaption>
    </figure>
  );
}
