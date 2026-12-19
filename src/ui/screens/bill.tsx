"use client";

import { Banknote, Minus, Plus, ReceiptText } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { parseRupees, toRupeeInput } from "@/domain/money";
import { billTotals, type Discount } from "@/lib/bill-math";
import { forStaff } from "@/lib/booking-time";
import { toLkMobile } from "@/lib/phone";
import { uuidv7 } from "@/lib/uuid";
import { cn } from "@/lib/utils";
import { useStore } from "@/offline/store";
import type { PayMethod, SnapBooking, SnapLine, Snapshot } from "@/offline/types";
import { Button } from "@/ui/button";
import { cardClass } from "@/ui/card";
import { EmptyState } from "@/ui/empty-state";
import { Field, SelectField } from "@/ui/fields";
import { Sheet } from "@/ui/sheet";
import { money, useName, WithData } from "./common";
import { Receipt } from "./receipt";

const PAY_METHODS: PayMethod[] = ["CASH", "CARD", "BANK", "QR"];
export const toCents = (v: string) => (v.trim() ? Number(parseRupees(v) ?? NaN) : 0);

export function BillScreen({ bookingId }: { bookingId?: string }) {
  // A new key clears the form for the next customer without reloading, so it works offline.
  const [round, setRound] = useState(0);
  return (
    <WithData>
      {(data) => (
        <NewBill
          key={`${bookingId ?? "new"}-${round}`}
          data={data}
          booking={round ? undefined : data.bookings.find((b) => b.id === bookingId)}
          onNext={() => setRound(round + 1)}
        />
      )}
    </WithData>
  );
}

function fromBooking(booking?: SnapBooking): SnapLine[] {
  return booking?.items.map((i) => ({ kind: "service", refId: i.serviceId, name: i.name, staffId: i.staffId, qty: 1, unitCents: i.priceCents })) ?? [];
}

function NewBill({ data, booking, onNext }: { data: Snapshot; booking?: SnapBooking; onNext: () => void }) {
  const t = useTranslations();
  const name = useName();
  const { branchId, dispatch, nextBillNumber } = useStore();
  const staff = data.staff.filter((s) => s.branchIds.includes(booking?.branchId ?? branchId));
  const [staffId, setStaffId] = useState(booking?.items[0]?.staffId ?? staff.find((s) => s.id === data.me.staffId)?.id ?? staff[0]?.id ?? "");
  const [lines, setLines] = useState<SnapLine[]>(() => fromBooking(booking));
  const known = data.customers.find((c) => c.id === booking?.customerId);
  const [phone, setPhone] = useState(known?.phone ?? "");
  const [customerName, setCustomerName] = useState(known?.name ?? "");
  const [discountText, setDiscountText] = useState("");
  const [percent, setPercent] = useState(false);
  const [tipText, setTipText] = useState("");
  const [paying, setPaying] = useState<Record<PayMethod, string>>({ CASH: "", CARD: "", BANK: "", QR: "" });
  const [more, setMore] = useState(false);
  const [doneId, setDoneId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const discountValue = toCents(discountText);
  const discount: Discount = !discountText || Number.isNaN(discountValue)
    ? null
    : percent ? { kind: "percent", basisPoints: Math.min(10_000, discountValue) } : { kind: "amount", cents: discountValue };
  const tip = toCents(tipText);
  const totals = billTotals(lines, discount, data.taxes, data.salon.taxInclusive, Number.isNaN(tip) ? 0 : tip);
  const match = data.customers.find((c) => c.phone && c.phone === toLkMobile(phone));
  const done = data.bills.find((b) => b.id === doneId);
  const held = booking?.deposit?.status === "PAID" && !booking.deposit.applied ? Math.min(booking.deposit.amountCents, totals.due) : 0;
  const toPay = totals.due - held;

  function add(line: SnapLine) {
    setError("");
    setLines((list) => {
      const at = list.findIndex((l) => l.refId === line.refId && l.staffId === line.staffId && l.unitCents === line.unitCents);
      return at < 0 ? [...list, line] : list.map((l, i) => (i === at ? { ...l, qty: l.qty + 1 } : l));
    });
  }
  const change = (i: number, patch: Partial<SnapLine>) =>
    setLines((list) => list.flatMap((l, n) => (n !== i ? [l] : (patch.qty ?? l.qty) < 1 ? [] : [{ ...l, ...patch }])));

  function save(payments: { method: PayMethod; amountCents: number }[]) {
    const paid = payments.reduce((n, p) => n + p.amountCents, 0);
    if (Number.isNaN(paid) || Number.isNaN(tip) || Number.isNaN(discountValue) || paid > toPay) return setError(t("bill.badAmounts"));
    if (phone && !toLkMobile(phone)) return setError(t("booking.badPhone"));
    if (paid < toPay && !toLkMobile(phone) && !customerName.trim()) return setError(t("bill.creditNeedsCustomer"));
    const branch = data.branches.find((b) => b.id === (booking?.branchId ?? branchId))!;
    const id = uuidv7();
    // Not awaited: the bill is saved on this device first, so the counter never waits on the network.
    void dispatch({
      type: "bill.create",
      payload: {
        id, branchId: branch.id, number: nextBillNumber(branch.name), createdAt: new Date().toISOString(), bookingId: booking?.id,
        customer: phone || customerName ? { id: match?.id ?? uuidv7(), name: customerName, phone: toLkMobile(phone) ?? "" } : undefined,
        lines, discount, taxes: data.taxes, taxInclusive: data.salon.taxInclusive, tipCents: totals.tip,
        payments: payments.filter((p) => p.amountCents > 0).map((p) => ({ id: uuidv7(), ...p })),
      },
    });
    setDoneId(id);
    setMore(false);
  }

  if (done) {
    return (
      <div className="mx-auto flex w-full max-w-md flex-col gap-3">
        <h1 className="text-3xl font-semibold">{t("bill.saved")}</h1>
        <Receipt data={data} bill={done} />
        <Button size="lg" variant="outline" onClick={onNext}>{t("today.newBill")}</Button>
      </div>
    );
  }

  const hasCatalog = data.services.some((s) => !s.hidden) || data.products.length > 0;
  return (
    <div data-wide className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <h1 className="flex-1 text-3xl font-semibold">{t("nav.bill")}</h1>
        <Button asChild variant="outline"><Link href="/bills">{t("bill.history")}</Link></Button>
      </div>
      {!hasCatalog && <EmptyState icon={ReceiptText} title={t("services.empty")} body={t("bill.addServices")} action={{ href: "/more/services", label: t("more.services") }} />}

      {/* Phones: the bill, then what can be added. Wide screens: side by side, the bill staying in view. */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,24rem)] lg:items-start">
      <div id="bill-cart" className="flex scroll-mt-32 flex-col gap-3 lg:sticky lg:top-20 lg:col-start-2 lg:row-start-1">
      {lines.length === 0 && <p className={cn(cardClass, "hidden p-6 text-center text-muted-foreground lg:block")}>{t("bill.emptyCart")}</p>}
      {lines.length > 0 && (
        <section className={cn(cardClass, "p-4")} aria-label={t("bill.lines")}>
          <ul className="divide-y">
            {lines.map((l, i) => (
              <li key={i} className="flex flex-col gap-1 py-2">
                <div className="flex justify-between gap-2">
                  <span className="font-medium">{l.name}</span>
                  <span>{money(totals.lineTotals[i] ?? 0)}</span>
                </div>
                <div className="flex items-center gap-1">
                  <Button variant="ghost" size="icon" aria-label={t("bill.less", { name: l.name })} onClick={() => change(i, { qty: l.qty - 1 })}><Minus aria-hidden /></Button>
                  <span className="w-6 text-center">{l.qty}</span>
                  <Button variant="ghost" size="icon" aria-label={t("bill.more", { name: l.name })} onClick={() => change(i, { qty: l.qty + 1 })}><Plus aria-hidden /></Button>
                  <select aria-label={`${l.name}: ${t("booking.stylist")}`} value={l.staffId ?? ""} onChange={(e) => change(i, { staffId: e.target.value || null })} className="h-12 min-w-0 flex-1 rounded-md border border-input bg-background px-2">
                    <option value="">—</option>
                    {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
              </li>
            ))}
          </ul>
          <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-3">
            {totals.discount > 0 && (<><dt>{t("receipt.discount")}</dt><dd>-{money(totals.discount)}</dd></>)}
            {totals.taxes.map((x) => (<div key={x.name} className="contents"><dt className="text-muted-foreground">{x.name}</dt><dd className="text-muted-foreground">{money(x.cents)}</dd></div>))}
            {totals.tip > 0 && (<><dt>{t("receipt.tip")}</dt><dd>{money(totals.tip)}</dd></>)}
            <dt className="mt-1 border-t pt-2 text-xl font-bold">{t("receipt.total")}</dt>
            <dd className="mt-1 border-t pt-2 text-right text-2xl font-bold text-primary tabular-nums" data-testid="total">{money(totals.due)}</dd>
            {held > 0 && (<><dt>{t("receipt.deposit")}</dt><dd>-{money(held)}</dd><dt className="font-semibold">{t("receipt.balance")}</dt><dd className="font-semibold">{money(toPay)}</dd></>)}
          </dl>
        </section>
      )}
      {lines.length > 0 && (
        <div className="grid grid-cols-2 gap-2">
          <Button size="lg" onClick={() => save([{ method: "CASH", amountCents: toPay }])}><Banknote aria-hidden />{t("receipt.cash")}</Button>
          <Button size="lg" variant="outline" onClick={() => setMore(true)}>{t("bill.options")}</Button>
        </div>
      )}
      {error && !more && <p role="alert" className="text-destructive">{error}</p>}
      </div>

      <div className="flex min-w-0 flex-col gap-3 lg:col-start-1 lg:row-start-1">
      <SelectField label={t("booking.stylist")} value={staffId} onChange={(e) => setStaffId(e.target.value)} options={staff.map((s) => ({ value: s.id, label: s.name }))} />
      {data.categories.map((c) => {
        const list = data.services.filter((s) => s.categoryId === c.id && !s.hidden);
        if (!list.length) return null;
        return (
          <fieldset key={c.id}>
            <legend className="mb-1 text-sm font-medium text-muted-foreground">{name(c)}</legend>
            <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
              {list.map((s) => {
                const rule = forStaff(s, staffId, data.overrides) ?? s;
                return (
                  <Button key={s.id} variant="outline" className="h-auto min-h-16 flex-col whitespace-normal py-2 text-sm"
                    onClick={() => add({ kind: "service", refId: s.id, name: s.nameEn, staffId: staffId || null, qty: 1, unitCents: rule.priceCents })}>
                    <span>{name(s)}</span>
                    <span className="text-muted-foreground">{money(rule.priceCents)}</span>
                  </Button>
                );
              })}
            </div>
          </fieldset>
        );
      })}
      {data.products.length > 0 && (
        <fieldset>
          <legend className="mb-1 text-sm font-medium text-muted-foreground">{t("bill.products")}</legend>
          <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
            {data.products.map((p) => (
              <Button key={p.id} variant="outline" className="h-auto min-h-16 flex-col whitespace-normal py-2 text-sm"
                onClick={() => add({ kind: "product", refId: p.id, name: p.name, staffId: null, qty: 1, unitCents: p.priceCents })}>
                <span>{p.name}</span>
                <span className="text-muted-foreground">{money(p.priceCents)}</span>
              </Button>
            ))}
          </div>
        </fieldset>
      )}

      </div>
      </div>

      {lines.length > 0 && (
        <a href="#bill-cart" className="fixed inset-x-3 bottom-20 z-10 flex min-h-12 items-center justify-center rounded-xl bg-foreground px-4 font-semibold text-background shadow-overlay lg:hidden">
          {t("bill.viewBill", { n: lines.reduce((n, l) => n + l.qty, 0), total: money(toPay) })}
        </a>
      )}

      {more && (
        <Sheet title={`${t("bill.options")} · ${money(toPay)}`} onClose={() => setMore(false)}>
          <Field label={t("booking.phone")} name="phone" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} hint={match?.name} />
          <Field label={t("booking.customerName")} name="customer" value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
          {Boolean(match?.memberBp) && (
            <Button variant="outline" onClick={() => { setPercent(true); setDiscountText(String(match!.memberBp / 100)); }}>
              {t("loyalty.memberDiscount", { percent: match!.memberBp / 100 })}
            </Button>
          )}
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <Field label={t("receipt.discount")} name="discount" inputMode="decimal" value={discountText} onChange={(e) => setDiscountText(e.target.value)} />
            </div>
            <Button variant={percent ? "outline" : "default"} aria-pressed={!percent} onClick={() => setPercent(false)}>Rs</Button>
            <Button variant={percent ? "default" : "outline"} aria-pressed={percent} onClick={() => setPercent(true)}>%</Button>
          </div>
          <Field label={t("receipt.tip")} name="tip" inputMode="decimal" value={tipText} onChange={(e) => setTipText(e.target.value)} />
          <fieldset className="grid grid-cols-2 gap-2">
            <legend className="mb-1 text-sm font-medium">{t("bill.split")}</legend>
            {PAY_METHODS.map((m) => (
              <div key={m} className="flex flex-col gap-1">
                <Field label={m === "QR" ? "LankaQR" : t(`receipt.${m.toLowerCase()}`)} name={`pay-${m}`} inputMode="decimal" value={paying[m]} onChange={(e) => setPaying({ ...paying, [m]: e.target.value })} />
                <Button variant="ghost" onClick={() => {
                  const others = PAY_METHODS.filter((x) => x !== m).reduce((n, x) => n + (toCents(paying[x]) || 0), 0);
                  setPaying({ ...paying, [m]: toRupeeInput(BigInt(Math.max(0, toPay - others))) });
                }}>{t("bill.rest")}</Button>
              </div>
            ))}
          </fieldset>
          {error && <p role="alert" className="text-destructive">{error}</p>}
          <Button size="lg" onClick={() => save(PAY_METHODS.map((m) => ({ method: m, amountCents: toCents(paying[m]) })))}>{t("bill.save")}</Button>
          <p className="text-sm text-muted-foreground">{t("bill.unpaidHint")}</p>
        </Sheet>
      )}
    </div>
  );
}
