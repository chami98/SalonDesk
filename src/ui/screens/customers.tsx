"use client";

import { Phone, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { eraseAction } from "@/app/_actions/account";
import { can } from "@/domain/permissions";
import { toLkMobile } from "@/lib/phone";
import { uuidv7 } from "@/lib/uuid";
import { useStore } from "@/offline/store";
import type { SnapCustomer, Snapshot } from "@/offline/types";
import { Button } from "@/ui/button";
import { EmptyState } from "@/ui/empty-state";
import { CheckField, Field, TextArea } from "@/ui/fields";
import { Sheet } from "@/ui/sheet";
import { WithData } from "./common";

export function CustomersScreen({ query }: { query: string }) {
  return <WithData>{(data) => <Customers data={data} query={query} />}</WithData>;
}

/** Matches a name, or a number typed any way (077…, +94 77…, last digits). */
export function matches(c: SnapCustomer, q: string) {
  const text = q.trim().toLowerCase();
  if (!text) return true;
  const digits = text.replace(/\D/g, "").replace(/^(0|94)/, "");
  return c.name.toLowerCase().includes(text) || (digits.length >= 3 && Boolean(c.phone?.includes(digits)));
}

function Customers({ data, query }: { data: Snapshot; query: string }) {
  const t = useTranslations();
  const { dispatch } = useStore();
  const [q, setQ] = useState(query);
  const [editing, setEditing] = useState<SnapCustomer | null>(null);
  const found = data.customers.filter((c) => matches(c, q));
  const asPhone = toLkMobile(q);

  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-2xl font-semibold">{t("nav.customers")}</h1>
      <Field label={t("customers.search")} name="q" value={q} onChange={(e) => setQ(e.target.value)} inputMode="search" />
      {asPhone && !data.customers.some((c) => c.phone === asPhone) && (
        <Button onClick={() => void dispatch({ type: "customer.save", payload: { id: uuidv7(), name: "", phone: asPhone } })}>
          {t("customers.quickAdd", { phone: asPhone })}
        </Button>
      )}
      <Button variant="outline" onClick={() => setEditing({ id: uuidv7(), name: "", phone: asPhone, notes: null, consent: false, allergies: null, memberBp: 0 })}>
        {t("customers.add")}
      </Button>
      {found.length === 0 ? (
        <EmptyState icon={Users} title={t("customers.emptyTitle")} body={t("customers.emptyBody")} />
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {found.slice(0, 100).map((c) => (
            <li key={c.id} className="flex items-center">
              <button type="button" onClick={() => setEditing(c)} className="flex min-h-14 min-w-0 flex-1 flex-col justify-center px-4 text-left">
                <span className="truncate font-medium">{c.name || c.phone}</span>
                {c.name && <span className="text-sm text-muted-foreground">{c.phone}</span>}
              </button>
              {c.phone && (
                <Button asChild variant="ghost" size="icon">
                  <a href={`tel:${c.phone}`} aria-label={`${t("public.call")} ${c.name || c.phone}`}><Phone aria-hidden /></a>
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {editing && (
        <CustomerSheet customer={editing} saved={data.customers.some((c) => c.id === editing.id)} onClose={() => setEditing(null)}
          extra={can(data.me.role, "customers.erase") && data.customers.some((c) => c.id === editing.id)
            ? <PrivacyTools customer={editing} onErased={() => setEditing(null)} />
            : null} />
      )}
    </div>
  );
}

/** Access and erasure requests (PDPA). Online only, for the owner. */
function PrivacyTools({ customer, onErased }: { customer: SnapCustomer; onErased: () => void }) {
  const t = useTranslations();
  const { refresh, online } = useStore();
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState("");
  return (
    <div className="flex flex-col gap-2 border-t pt-3">
      <Button asChild variant="ghost"><a href={`/api/customers/${customer.id}`} download>{t("privacy.exportOne")}</a></Button>
      <Button
        variant={asking ? "destructive" : "ghost"}
        disabled={!online}
        onClick={async () => {
          if (!asking) return setAsking(true);
          const r = await eraseAction(customer.id);
          if (r.error) return setError(t(`errors.${r.error}`));
          await refresh();
          onErased();
        }}
      >
        {asking ? t("privacy.confirmErase") : t("privacy.erase")}
      </Button>
      {error && <p role="alert" className="text-destructive">{error}</p>}
    </div>
  );
}

function CustomerSheet({ customer, saved, onClose, extra }: { customer: SnapCustomer; saved: boolean; onClose: () => void; extra?: React.ReactNode }) {
  const t = useTranslations();
  const { dispatch, discard, online } = useStore();
  const [name, setName] = useState(customer.name);
  const [phone, setPhone] = useState(customer.phone ?? "");
  const [notes, setNotes] = useState(customer.notes ?? "");
  const [consent, setConsent] = useState(customer.consent);
  const [error, setError] = useState("");
  return (
    <Sheet title={customer.name || customer.phone || t("customers.add")} onClose={onClose}>
      {customer.allergies && <p role="note" className="rounded-md border border-destructive p-2 font-medium">{t("profile.allergies")}: {customer.allergies}</p>}
      {saved && online && <Button asChild variant="outline"><a href={`/customers/${customer.id}`}>{t("profile.open")}</a></Button>}
      <Field label={t("booking.phone")} name="phone" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
      <Field label={t("booking.customerName")} name="name" value={name} onChange={(e) => setName(e.target.value)} />
      <TextArea label={t("customers.notes")} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} />
      <CheckField label={t("customers.consent")} checked={consent} onChange={(e) => setConsent(e.target.checked)} />
      {error && <p role="alert" className="text-destructive">{error}</p>}
      <Button
        size="lg"
        onClick={async () => {
          if (phone && !toLkMobile(phone)) return setError(t("booking.badPhone"));
          if (!phone && !name.trim()) return setError(t("errors.invalid"));
          const result = await dispatch({
            type: "customer.save",
            payload: { id: customer.id, name, phone: phone ? toLkMobile(phone)! : "", notes, ...(consent !== customer.consent ? { consent } : {}) },
          });
          if (result && !result.ok) {
            discard(result.opId);
            return setError(t(`errors.${result.error ?? "invalid"}`));
          }
          onClose();
        }}
      >
        {t("common.save")}
      </Button>
      {extra}
    </Sheet>
  );
}
