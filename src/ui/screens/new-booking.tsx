"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { busyIntervals, forStaff } from "@/lib/booking-time";
import { toLkMobile } from "@/lib/phone";
import { atMinutes, colomboDate, fromMinutes, minutesInto, toMinutes } from "@/lib/time";
import { uuidv7 } from "@/lib/uuid";
import { useStore } from "@/offline/store";
import type { Snapshot } from "@/offline/types";
import { Button } from "@/ui/button";
import { Field, SelectField } from "@/ui/fields";
import { useNotify } from "@/ui/notify";
import { Sheet, SheetFooter } from "@/ui/sheet";
import { money, useName } from "./common";

type Props = { data: Snapshot; walkIn: boolean; date?: string; minutes?: number; staffId?: string; onClose: () => void };

const roundedNow = (date: string) => Math.floor(minutesInto(date, new Date()) / 5) * 5;

export function NewBooking({ data, walkIn, date: initialDate, minutes, staffId: initialStaff, onClose }: Props) {
  const t = useTranslations();
  const name = useName();
  const notify = useNotify();
  const { branchId, dispatch, discard } = useStore();
  const staff = data.staff.filter((s) => s.bookable && s.branchIds.includes(branchId));
  const today = colomboDate();

  const [picked, setPicked] = useState<string[]>([]);
  const [staffId, setStaffId] = useState(initialStaff ?? staff.find((s) => s.id === data.me.staffId)?.id ?? staff[0]?.id ?? "");
  const [date, setDate] = useState(initialDate ?? today);
  const [time, setTime] = useState(fromMinutes(minutes ?? (walkIn ? roundedNow(initialDate ?? today) : 9 * 60)));
  const [phone, setPhone] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const rules = picked.flatMap((id) => {
    const s = data.services.find((x) => x.id === id);
    const r = s && forStaff(s, staffId, data.overrides);
    return r ? [r] : [];
  });
  const known = data.customers.find((c) => c.phone && c.phone === toLkMobile(phone));
  const onLeave = staff.find((s) => s.id === staffId)?.leaves.some((l) => date >= l.fromDate && date <= l.toDate);

  async function save() {
    setError("");
    const at = toMinutes(time);
    if (!picked.length) return setError(t("booking.pickService"));
    if (rules.length !== picked.length) return setError(t("booking.stylistCannot"));
    if (at === null) return setError(t("errors.invalid"));
    if (phone && !toLkMobile(phone)) return setError(t("booking.badPhone"));
    setBusy(true);
    const customer =
      phone || customerName ? { id: known?.id ?? uuidv7(), name: customerName, phone: phone ? toLkMobile(phone)! : "" } : undefined;
    const result = await dispatch({
      type: "booking.create",
      payload: {
        id: uuidv7(), branchId, walkIn, customer,
        startsAt: atMinutes(date, at).toISOString(),
        items: picked.map((serviceId) => ({ serviceId, staffId })),
      },
    });
    setBusy(false);
    if (result && !result.ok) {
      discard(result.opId);
      return setError(t(`errors.${result.error ?? "invalid"}`));
    }
    notify(t(walkIn ? "toast.walkIn" : "toast.booking"));
    onClose();
  }

  return (
    <Sheet title={walkIn ? t("booking.walkIn") : t("booking.new")} onClose={onClose} keep={picked.length > 0}>
      <form noValidate className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      {data.services.every((s) => s.hidden) && <p className="text-muted-foreground">{t("services.empty")}</p>}
      {data.categories.map((c) => {
        const list = data.services.filter((s) => s.categoryId === c.id && !s.hidden);
        if (!list.length) return null;
        return (
          <fieldset key={c.id}>
            <legend className="mb-1 text-sm font-medium text-muted-foreground">{name(c)}</legend>
            <div className="flex flex-wrap gap-2">
              {list.map((s) => {
                const on = picked.includes(s.id);
                return (
                  <Button
                    key={s.id}
                    type="button"
                    variant={on ? "default" : "outline"}
                    aria-pressed={on}
                    className="h-auto min-h-12 whitespace-normal py-2 text-sm"
                    onClick={() => setPicked(on ? picked.filter((x) => x !== s.id) : [...picked, s.id])}
                  >
                    {name(s)}
                  </Button>
                );
              })}
            </div>
          </fieldset>
        );
      })}
      <SelectField label={t("booking.stylist")} value={staffId} onChange={(e) => setStaffId(e.target.value)} options={staff.map((s) => ({ value: s.id, label: s.name }))} />
      {onLeave && <p role="status" className="text-destructive">{t("booking.onLeave")}</p>}
      <div className="grid grid-cols-2 gap-2">
        <Field label={t("booking.date")} name="date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <Field label={t("booking.time")} name="time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
      </div>
      <Field label={t("booking.phone")} name="phone" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} hint={known?.name} />
      <Field label={t("booking.customerName")} name="customer" value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder={known?.name} />
      <SheetFooter>
        {rules.length > 0 && (
          <p className="font-medium">
            {t("services.minutes", { n: busyIntervals(rules).total })} · {money(rules.reduce((n, r) => n + r.priceCents, 0))}
          </p>
        )}
        {error && <p role="alert" className="text-destructive">{error}</p>}
        <Button type="submit" size="lg" disabled={busy || !staffId}>{t("common.save")}</Button>
      </SheetFooter>
      </form>
    </Sheet>
  );
}
