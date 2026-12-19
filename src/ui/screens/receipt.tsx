"use client";

import { MessageCircle, MessageSquare, Printer } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { createPortal } from "react-dom";
import { toLkMobile } from "@/lib/phone";
import { printDirect } from "@/lib/printer";
import { receiptRows, receiptText, type Labels, type Row } from "@/lib/receipt";
import { useStore } from "@/offline/store";
import type { SnapBill, Snapshot } from "@/offline/types";
import { Button } from "@/ui/button";
import { Field } from "@/ui/fields";

export function useLabels(): Labels {
  const t = useTranslations("receipt");
  const locale = useLocale();
  return {
    locale, bill: t("bill"), subtotal: t("subtotal"), discount: t("discount"), tax: t("tax"), tip: t("tip"), total: t("total"),
    paid: t("paid"), balance: t("balance"), thanks: t("thanks"),
    method: { DEPOSIT: t("deposit"), CASH: t("cash"), CARD: t("card"), BANK: t("bank"), QR: "LankaQR", VOUCHER: t("voucher"), POINTS: t("points"), PACKAGE: t("package") },
  };
}

function Paper({ rows }: { rows: Row[] }) {
  return (
    <div className="flex flex-col text-sm">
      {rows.map((r, i) =>
        r === "rule" ? (
          <hr key={i} className="my-1 border-dashed" />
        ) : (
          <p key={i} className={`flex justify-between gap-3 ${r.center ? "justify-center text-center" : ""} ${r.bold ? "font-bold" : ""} ${r.big ? "text-base" : ""}`}>
            <span className="min-w-0 break-words">{r.left}</span>
            {r.right && <span className="shrink-0">{r.right}</span>}
          </p>
        ),
      )}
    </div>
  );
}

export function Receipt({ data, bill }: { data: Snapshot; bill: SnapBill }) {
  const t = useTranslations();
  const labels = useLabels();
  const { dispatch } = useStore();
  const customer = data.customers.find((c) => c.id === bill.customerId);
  const [phone, setPhone] = useState(customer?.phone ?? "");
  const [notice, setNotice] = useState("");
  const [printing, setPrinting] = useState(false);
  const rows = receiptRows(data, bill, labels);
  const printer = data.printers.find((p) => p.branchId === bill.branchId) ?? { widthMm: 58 as const, method: "system" as const };
  const to = toLkMobile(phone);

  async function print() {
    setNotice("");
    if (printer.method === "system") {
      setPrinting(true);
      // Let the print copy render before the dialog opens.
      return void requestAnimationFrame(() => requestAnimationFrame(() => window.print()));
    }
    try {
      await printDirect(printer.method, rows, printer.widthMm);
    } catch {
      setNotice(t("receipt.printFailed"));
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-md border bg-card p-3" data-testid="receipt">
        <Paper rows={rows} />
      </div>
      <Button size="lg" onClick={() => void print()}><Printer aria-hidden />{t("qr.print")}</Button>
      <Field label={t("booking.phone")} name="receiptPhone" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
      <div className="grid grid-cols-2 gap-2">
        <Button asChild={Boolean(to)} variant="outline" disabled={!to}>
          {to ? (
            <a href={`https://wa.me/${to.slice(1)}?text=${encodeURIComponent(receiptText(rows))}`} target="_blank" rel="noreferrer">
              <MessageCircle aria-hidden />WhatsApp
            </a>
          ) : (
            <><MessageCircle aria-hidden />WhatsApp</>
          )}
        </Button>
        <Button
          variant="outline"
          disabled={!to}
          onClick={async () => {
            const r = await dispatch({ type: "receipt.sms", payload: { billId: bill.id, phone: to! } });
            setNotice(!r ? t("receipt.smsWaiting") : r.ok ? t("receipt.smsSent") : t(`errors.${r.error ?? "invalid"}`));
          }}
        >
          <MessageSquare aria-hidden />SMS
        </Button>
      </div>
      {notice && <p role="status">{notice}</p>}
      {printing &&
        createPortal(
          <div id="print-receipt" style={{ width: `${printer.widthMm}mm` }}>
            <style>{`@page { size: ${printer.widthMm}mm auto; margin: 0 }`}</style>
            <Paper rows={rows} />
          </div>,
          document.body,
        )}
    </div>
  );
}
