"use client";

import { Banknote, ChevronDown, ChevronUp, Minus, Plus, ReceiptText, Ticket } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { payVoucherAction } from "@/app/_actions/loyalty";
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
import { Select } from "@/ui/input";
import { Sheet, SheetFooter } from "@/ui/sheet";
import { money, useName, WithData } from "./common";
import { Receipt } from "./receipt";
import { VoucherSheet } from "./voucher-sheet";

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
  const { branchId, dispatch, nextBillNumber, online, refresh } = useStore();
  const [voucher, setVoucher] = useState(false);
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
  // Phones keep the bill folded at the bottom, so adding an item never moves the list.
  const [open, setOpen] = useState(false);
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

  /** `voucherCovers` is paid straight afterwards, so it is not the customer's credit. */
  function save(payments: { method: PayMethod; amountCents: number }[], voucherCovers = 0) {
    // Already saving: a second tap must not make a second bill.
    if (doneId) return;
    const paid = payments.reduce((n, p) => n + p.amountCents, 0);
    if (Number.isNaN(paid) || Number.isNaN(tip) || Number.isNaN(discountValue) || paid > toPay) return void setError(t("bill.badAmounts"));
    if (phone && !toLkMobile(phone)) return void setError(t("booking.badPhone"));
    if (paid + voucherCovers < toPay && !toLkMobile(phone) && !customerName.trim()) return void setError(t("bill.creditNeedsCustomer"));
    const branch = data.branches.find((b) => b.id === (booking?.branchId ?? branchId))!;
    const id = uuidv7();
    // Not awaited: the bill is saved on this device first, so the counter never waits on the network.
    const sent = dispatch({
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
    return { id, sent };
  }

  // A voucher's balance lives on the server, so the bill has to arrive there first.
  async function payWithVoucher({ code, covers }: { code: string; covers: number }, rest: PayMethod) {
    const saved = save([{ method: rest, amountCents: toPay - covers }], covers);
    if (!saved) return;
    setVoucher(false);
    const result = await saved.sent;
    const paid = result?.ok ? await payVoucherAction(saved.id, code).catch(() => null) : null;
    if (!paid?.ok) return setError(t("loyalty.voucherNotUsed"));
    await refresh();
  }

  if (done) {
    return (
      <div className="mx-auto flex w-full max-w-md flex-col gap-3">
        <h1 className="text-3xl font-semibold">{t("bill.saved")}</h1>
        {error && <p role="alert" className="text-destructive">{error}</p>}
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

      {/* Phones: what can be added, with the bill held at the bottom. Wide screens: side by side. */}
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(20rem,24rem)] lg:items-start">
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

      {lines.length === 0 ? (
        <p className={cn(cardClass, "hidden p-6 text-center text-muted-foreground lg:col-start-2 lg:row-start-1 lg:block")}>{t("bill.emptyCart")}</p>
      ) : (
      <section
        aria-label={t("bill.lines")}
        className="sticky bottom-[var(--nav-h)] z-10 -mx-4 flex flex-col gap-2 border-t bg-card px-4 py-3 shadow-overlay md:-mx-8 md:px-8 lg:top-[var(--header-h)] lg:bottom-auto lg:col-start-2 lg:row-start-1 lg:mx-0 lg:rounded-xl lg:border lg:p-4 lg:shadow-card"
      >
        <div id="bill-details" className={cn("max-h-[45dvh] overflow-y-auto lg:block lg:max-h-none", !open && "hidden")}>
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
                  <Select aria-label={`${l.name}: ${t("booking.stylist")}`} value={l.staffId ?? ""} onChange={(e) => change(i, { staffId: e.target.value || null })} className="w-auto flex-1 px-2">
                    <option value="">—</option>
                    {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </Select>
                </div>
              </li>
            ))}
          </ul>
          <dl className="grid grid-cols-[1fr_auto]">
            {totals.discount > 0 && (<><dt>{t("receipt.discount")}</dt><dd>-{money(totals.discount)}</dd></>)}
            {totals.taxes.map((x) => (<div key={x.name} className="contents"><dt className="text-muted-foreground">{x.name}</dt><dd className="text-muted-foreground">{money(x.cents)}</dd></div>))}
            {totals.tip > 0 && (<><dt>{t("receipt.tip")}</dt><dd>{money(totals.tip)}</dd></>)}
          </dl>
        </div>
        <div className="flex items-center gap-2 lg:border-t lg:pt-2">
          <Button variant="ghost" className="min-w-0 flex-1 justify-start px-1 lg:hidden" aria-expanded={open} aria-controls="bill-details" onClick={() => setOpen(!open)}>
            {open ? <ChevronDown aria-hidden /> : <ChevronUp aria-hidden />}
            <span className="shrink-0">{t("bill.items", { n: lines.reduce((n, l) => n + l.qty, 0) })}</span>
            <span className="truncate text-sm font-normal text-muted-foreground">{lines.map((l) => l.name).join(", ")}</span>
          </Button>
          <dl className="ml-auto flex items-baseline gap-2 lg:ml-0 lg:w-full lg:justify-between">
            <dt className="sr-only lg:not-sr-only lg:text-xl lg:font-bold">{t("receipt.total")}</dt>
            <dd className="text-2xl font-bold whitespace-nowrap text-primary tabular-nums" data-testid="total">{money(totals.due)}</dd>
          </dl>
        </div>
        {held > 0 && (
          <dl className="grid grid-cols-[1fr_auto]">
            <dt>{t("receipt.deposit")}</dt><dd>-{money(held)}</dd>
            <dt className="font-semibold">{t("receipt.balance")}</dt><dd className="font-semibold">{money(toPay)}</dd>
          </dl>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Button size="lg" onClick={() => save([{ method: "CASH", amountCents: toPay }])}><Banknote aria-hidden />{t("receipt.cash")}</Button>
          <Button size="lg" variant="outline" onClick={() => setMore(true)}>{t("bill.options")}</Button>
          {toPay > 0 && (
            <Button size="lg" variant="outline" className="col-span-2" disabled={!online} onClick={() => { setError(""); setVoucher(true); }}>
              <Ticket aria-hidden />{online ? t("loyalty.voucher") : t("loyalty.voucherOnline")}
            </Button>
          )}
        </div>
        {error && !more && !voucher && <p role="alert" className="text-destructive">{error}</p>}
      </section>
      )}
      </div>

      {voucher && <VoucherSheet toPay={toPay} error={error} onPay={payWithVoucher} onClose={() => setVoucher(false)} />}

      {more && (
        <Sheet title={`${t("bill.options")} · ${money(toPay)}`} onClose={() => setMore(false)}>
          <form noValidate className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); save(PAY_METHODS.map((m) => ({ method: m, amountCents: toCents(paying[m]) }))); }}>
          <Field label={t("booking.phone")} name="phone" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} hint={match?.name} />
          <Field label={t("booking.customerName")} name="customer" value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
          {Boolean(match?.memberBp) && (
            <Button type="button" variant="outline" onClick={() => { setPercent(true); setDiscountText(String(match!.memberBp / 100)); }}>
              {t("loyalty.memberDiscount", { percent: match!.memberBp / 100 })}
            </Button>
          )}
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <Field label={t("receipt.discount")} name="discount" inputMode="decimal" value={discountText} onChange={(e) => setDiscountText(e.target.value)} />
            </div>
            <Button type="button" variant={percent ? "outline" : "default"} aria-pressed={!percent} onClick={() => setPercent(false)}>Rs</Button>
            <Button type="button" variant={percent ? "default" : "outline"} aria-pressed={percent} onClick={() => setPercent(true)}>%</Button>
          </div>
          <Field label={t("receipt.tip")} name="tip" inputMode="decimal" value={tipText} onChange={(e) => setTipText(e.target.value)} />
          <fieldset className="grid grid-cols-2 gap-2">
            <legend className="mb-1 text-sm font-medium">{t("bill.split")}</legend>
            {PAY_METHODS.map((m) => (
              <div key={m} className="flex flex-col gap-1">
                <Field label={m === "QR" ? "LankaQR" : t(`receipt.${m.toLowerCase()}`)} name={`pay-${m}`} inputMode="decimal" value={paying[m]} onChange={(e) => setPaying({ ...paying, [m]: e.target.value })} />
                <Button type="button" variant="ghost" onClick={() => {
                  const others = PAY_METHODS.filter((x) => x !== m).reduce((n, x) => n + (toCents(paying[x]) || 0), 0);
                  setPaying({ ...paying, [m]: toRupeeInput(BigInt(Math.max(0, toPay - others))) });
                }}>{t("bill.rest")}</Button>
              </div>
            ))}
          </fieldset>
          <p className="text-sm text-muted-foreground">{t("bill.unpaidHint")}</p>
          <SheetFooter>
            {error && <p role="alert" className="text-destructive">{error}</p>}
            <Button type="submit" size="lg">{t("bill.save")}</Button>
          </SheetFooter>
          </form>
        </Sheet>
      )}
    </div>
  );
}
