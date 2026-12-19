"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { checkVoucherAction } from "@/app/_actions/loyalty";
import type { PayMethod } from "@/offline/types";
import { Button } from "@/ui/button";
import { Field, SelectField } from "@/ui/fields";
import { Sheet, SheetFooter } from "@/ui/sheet";
import { money } from "./common";

/** Enter a gift voucher's code, see what it covers, and say how the rest is paid. */
export function VoucherSheet({ toPay, error, onPay, onClose }: {
  toPay: number;
  error: string;
  onPay: (voucher: { code: string; covers: number }, rest: PayMethod) => Promise<void>;
  onClose: () => void;
}) {
  const t = useTranslations();
  const [code, setCode] = useState("");
  const [balance, setBalance] = useState<number | null>(null);
  const [rest, setRest] = useState<PayMethod>("CASH");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const covers = balance === null ? 0 : Math.min(balance, toPay);

  async function submit() {
    setProblem("");
    setBusy(true);
    try {
      if (balance !== null) return await onPay({ code, covers }, rest);
      const r = await checkVoucherAction(code);
      if (r.balanceCents === undefined) setProblem(t(r.error === "notFound" || r.error === "invalid" ? "loyalty.badVoucher" : `errors.${r.error ?? "invalid"}`));
      else setBalance(r.balanceCents);
    } catch {
      setProblem(t("public.loadFailed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet title={`${t("loyalty.voucher")} · ${money(toPay)}`} onClose={onClose}>
      <form noValidate className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <Field label={t("loyalty.code")} name="code" autoComplete="off" autoCapitalize="characters" value={code} onChange={(e) => { setCode(e.target.value); setBalance(null); }} />
        {balance !== null && (
          <dl role="status" className="grid grid-cols-[1fr_auto] gap-1">
            <dt>{t("loyalty.onVoucher")}</dt><dd>{money(balance)}</dd>
            <dt>{t("loyalty.pays")}</dt><dd className="font-semibold">{money(covers)}</dd>
            <dt>{t("loyalty.stillToPay")}</dt><dd className="font-semibold">{money(toPay - covers)}</dd>
          </dl>
        )}
        {balance !== null && covers < toPay && (
          <SelectField label={t("loyalty.restBy")} value={rest} onChange={(e) => setRest(e.target.value as PayMethod)}
            options={(["CASH", "CARD", "BANK", "QR"] as const).map((m) => ({ value: m, label: m === "QR" ? "LankaQR" : t(`receipt.${m.toLowerCase()}`) }))} />
        )}
        <SheetFooter>
          {(problem || error) && <p role="alert" className="text-destructive">{problem || error}</p>}
          <Button type="submit" size="lg" disabled={busy || !code.trim()}>{balance === null ? t("loyalty.check") : t("bill.save")}</Button>
        </SheetFooter>
      </form>
    </Sheet>
  );
}
