"use client";

import { ReceiptText } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { refundAction, voidAction } from "@/app/_actions/billing";
import { can } from "@/domain/permissions";
import { toRupeeInput } from "@/domain/money";
import { timeLabel } from "@/lib/time";
import { uuidv7 } from "@/lib/uuid";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useStore } from "@/offline/store";
import type { PayMethod, SnapBill, Snapshot } from "@/offline/types";
import { Avatar } from "@/ui/avatar";
import { Button } from "@/ui/button";
import { cardClass } from "@/ui/card";
import { Segmented } from "@/ui/segmented";
import { EmptyState } from "@/ui/empty-state";
import { Badge, Field, SelectField } from "@/ui/fields";
import { Sheet } from "@/ui/sheet";
import { Toast } from "@/ui/toast";
import { toCents } from "./bill";
import { money, WithData } from "./common";
import { Receipt } from "./receipt";

export function BillsScreen() {
  return <WithData>{(data) => <Bills data={data} />}</WithData>;
}

const balance = (b: SnapBill) => (b.status === "VOID" ? 0 : b.totalCents + b.tipCents - b.paidCents);

function Bills({ data }: { data: Snapshot }) {
  const t = useTranslations();
  const { branchId } = useStore();
  const locale = useLocale();
  const [unpaidOnly, setUnpaidOnly] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const bills = data.bills.filter((b) => b.branchId === branchId && (!unpaidOnly || balance(b) > 0));
  const open = data.bills.find((b) => b.id === openId);
  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-3xl font-semibold">{t("bill.history")}</h1>
      <Segmented label={t("bill.history")} value={unpaidOnly ? "unpaid" : "all"} onChange={(v) => setUnpaidOnly(v === "unpaid")}
        options={[{ value: "all", label: t("bill.all") }, { value: "unpaid", label: t("bill.unpaid") }]} />
      {bills.length === 0 && <EmptyState icon={ReceiptText} title={t("bill.none")} body={t("bill.noneBody")} action={{ href: "/bill", label: t("today.newBill") }} />}
      <ul className={cn(cardClass, "divide-y overflow-hidden empty:hidden")}>
        {bills.map((b) => (
          <li key={b.id}>
            <button type="button" onClick={() => setOpenId(b.id)} className="flex min-h-16 w-full items-center gap-3 px-3 text-left transition-colors hover:bg-accent">
              <Avatar name={data.customers.find((c) => c.id === b.customerId)?.name ?? ""} className="max-sm:hidden" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{data.customers.find((c) => c.id === b.customerId)?.name || b.number}</span>
                <span className="text-sm text-muted-foreground">{formatDate(b.createdAt, locale)} {timeLabel(b.createdAt)}</span>
              </span>
              {b.pending && <Badge>{t("sync.notSent")}</Badge>}
              {b.status !== "PAID" && <Badge tone={b.status === "VOID" ? "neutral" : "warning"}>{t(`bill.status.${b.status}`)}</Badge>}
              <span className={cn("font-semibold tabular-nums", b.status === "VOID" && "text-muted-foreground line-through")}>{money(b.totalCents + b.tipCents)}</span>
            </button>
          </li>
        ))}
      </ul>
      {open && <BillSheet data={data} bill={open} onClose={() => setOpenId(null)} />}
    </div>
  );
}

function BillSheet({ data, bill, onClose }: { data: Snapshot; bill: SnapBill; onClose: () => void }) {
  const t = useTranslations();
  const { dispatch, refresh, online } = useStore();
  const [method, setMethod] = useState<PayMethod>("CASH");
  const [amount, setAmount] = useState(toRupeeInput(BigInt(balance(bill))));
  const [mode, setMode] = useState<"none" | "void" | "refund">("none");
  const [reason, setReason] = useState("");
  const [refundText, setRefundText] = useState("");
  const [error, setError] = useState("");
  // Said inside the sheet: a message on the page behind a modal cannot be seen.
  const [note, setNote] = useState({ id: 0, text: "" });
  const say = (text: string) => setNote((last) => ({ id: last.id + 1, text }));
  const due = balance(bill);
  const methods = (["CASH", "CARD", "BANK", "QR"] as const).map((m) => ({ value: m, label: m === "QR" ? "LankaQR" : t(`receipt.${m.toLowerCase()}`) }));

  async function reverse() {
    setError("");
    if (reason.trim().length < 3) return setError(t("bill.needReason"));
    const r = mode === "void" ? await voidAction(bill.id, reason) : await refundAction(bill.id, { amountCents: toCents(refundText), method, reason });
    if (r.error) return setError(t(`errors.${r.error}`));
    await refresh();
    say(t(mode === "void" ? "toast.voided" : "toast.refunded"));
    setMode("none");
  }

  return (
    <Sheet title={bill.number} onClose={onClose}>
      {bill.status === "VOID" && <p role="status" className="font-semibold text-destructive">{t("bill.status.VOID")}</p>}
      {bill.refundedCents > 0 && <p role="status">{t("bill.refunded", { amount: money(bill.refundedCents) })}</p>}
      {due > 0 && (
        <div className="flex flex-col gap-2 rounded-xl border p-3">
          <p className="font-semibold">{t("receipt.balance")}: {money(due)}</p>
          <Field label={t("bill.amount")} name="amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
          <SelectField label={t("bill.method")} value={method} onChange={(e) => setMethod(e.target.value as PayMethod)} options={methods} />
          <Button
            onClick={() => {
              const cents = toCents(amount);
              if (!(cents > 0 && cents <= due)) return setError(t("bill.badAmounts"));
              setError("");
              void dispatch({ type: "bill.payment", payload: { billId: bill.id, createdAt: new Date().toISOString(), payments: [{ id: uuidv7(), method, amountCents: cents }] } })
                // A refusal is listed under Needs attention, so it is not called saved here.
                .then((r) => (!r || r.ok) && say(t("toast.payment")));
            }}
          >
            {t("bill.collect")}
          </Button>
          {!bill.pending && online && (
            <Button asChild variant="outline"><a href={`/bills/${bill.id}/redeem`}>{t("loyalty.redeem")}</a></Button>
          )}
        </div>
      )}
      <Receipt data={data} bill={bill} />
      {can(data.me.role, "bill.void") && bill.status !== "VOID" && !bill.pending && (
        <>
          {!online && <p className="text-sm text-muted-foreground">{t("bill.onlineOnly")}</p>}
          <div className="grid grid-cols-2 gap-2">
            <Button variant="ghost" disabled={!online || bill.refundedCents > 0} onClick={() => setMode("void")}>{t("bill.void")}</Button>
            <Button variant="ghost" disabled={!online || bill.paidCents <= bill.refundedCents} onClick={() => { setMode("refund"); setRefundText(toRupeeInput(BigInt(bill.paidCents - bill.refundedCents))); }}>{t("bill.refund")}</Button>
          </div>
        </>
      )}
      {mode !== "none" && (
        <div className="flex flex-col gap-2 rounded-xl border border-destructive p-3">
          {mode === "refund" && (
            <>
              <Field label={t("bill.amount")} name="refund" inputMode="decimal" value={refundText} onChange={(e) => setRefundText(e.target.value)} />
              <SelectField label={t("bill.method")} value={method} onChange={(e) => setMethod(e.target.value as PayMethod)} options={methods} />
            </>
          )}
          <Field label={t("bill.reason")} name="reason" value={reason} onChange={(e) => setReason(e.target.value)} />
          <Button variant="destructive" onClick={() => void reverse()}>{mode === "void" ? t("bill.void") : t("bill.refund")}</Button>
        </div>
      )}
      {error && <p role="alert" className="text-destructive">{error}</p>}
      {note.id > 0 && <Toast key={note.id}>{note.text}</Toast>}
    </Sheet>
  );
}
