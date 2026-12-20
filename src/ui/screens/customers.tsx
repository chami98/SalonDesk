"use client";

import { Phone, UserPlus, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { eraseAction } from "@/app/_actions/account";
import { can } from "@/domain/permissions";
import { formatPhone } from "@/lib/format";
import { toLkMobile } from "@/lib/phone";
import { cn } from "@/lib/utils";
import { uuidv7 } from "@/lib/uuid";
import { useStore } from "@/offline/store";
import type { SnapCustomer, Snapshot } from "@/offline/types";
import { Avatar } from "@/ui/avatar";
import { Badge } from "@/ui/badge";
import { Button } from "@/ui/button";
import { cardClass } from "@/ui/card";
import { EmptyState } from "@/ui/empty-state";
import { CheckField, Field, TextArea } from "@/ui/fields";
import { Segmented } from "@/ui/segmented";
import { useNotify } from "@/ui/notify";
import { Sheet, SheetFooter } from "@/ui/sheet";
import { WithData } from "./common";

export function CustomersScreen({ query, adding }: { query: string; adding?: boolean }) {
  return <WithData>{(data) => <Customers data={data} query={query} adding={adding} />}</WithData>;
}

const FILTERS = {
  all: () => true,
  members: (c: SnapCustomer) => c.memberBp > 0,
  allergy: (c: SnapCustomer) => Boolean(c.allergies),
  offers: (c: SnapCustomer) => c.consent,
};

/** Matches a name, or a number typed any way (077…, +94 77…, last digits). */
export function matches(c: SnapCustomer, q: string) {
  const text = q.trim().toLowerCase();
  if (!text) return true;
  const digits = text.replace(/\D/g, "").replace(/^(0|94)/, "");
  return c.name.toLowerCase().includes(text) || (digits.length >= 3 && Boolean(c.phone?.includes(digits)));
}

const blank = (phone: string | null = ""): SnapCustomer => ({ id: uuidv7(), name: "", phone, notes: null, consent: false, allergies: null, memberBp: 0 });

function Customers({ data, query, adding }: { data: Snapshot; query: string; adding?: boolean }) {
  const t = useTranslations();
  const { dispatch } = useStore();
  const notify = useNotify();
  const [q, setQ] = useState(query);
  const [editing, setEditing] = useState<SnapCustomer | null>(() => (adding ? blank() : null));
  const [filter, setFilter] = useState<keyof typeof FILTERS>("all");
  const found = data.customers.filter((c) => matches(c, q) && FILTERS[filter](c));
  const narrowed = Boolean(q.trim()) || filter !== "all";
  const asPhone = toLkMobile(q);

  return (
    <div data-wide className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold">{t("nav.customers")}</h1>
        <Button variant="outline" onClick={() => setEditing(blank(asPhone))}>
          <UserPlus aria-hidden />{t("customers.add")}
        </Button>
      </div>
      <Field label={t("customers.search")} name="q" inputMode="search" value={q} onChange={(e) => setQ(e.target.value)} />
      <Segmented label={t("customers.filter")} value={filter} onChange={(v) => setFilter(v as keyof typeof FILTERS)}
        options={(Object.keys(FILTERS) as (keyof typeof FILTERS)[]).map((k) => ({ value: k, label: t(`customers.${k}`) }))} />
      {asPhone && !data.customers.some((c) => c.phone === asPhone) && (
        <Button onClick={() => { void dispatch({ type: "customer.save", payload: { id: uuidv7(), name: "", phone: asPhone } }).then((r) => (!r || r.ok) && notify(t("toast.customer"))); }}>
          {t("customers.quickAdd", { phone: formatPhone(asPhone) })}
        </Button>
      )}
      {found.length === 0 ? (
        <EmptyState icon={Users} title={t(narrowed ? "customers.noMatch" : "customers.emptyTitle")} body={t(narrowed ? "customers.noMatchBody" : "customers.emptyBody")} />
      ) : (
        <ul className="grid gap-2 lg:grid-cols-2">
          {found.slice(0, 100).map((c) => (
            <li key={c.id} className={cn(cardClass, "flex min-w-0 items-center transition-colors hover:border-primary/40")}>
              <button type="button" onClick={() => setEditing(c)} className="flex min-h-16 min-w-0 flex-1 items-center gap-3 rounded-l-xl px-3 py-2 text-left">
                <Avatar name={c.name} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-medium">{c.name || formatPhone(c.phone ?? "")}</span>
                  {c.name && c.phone && <span className="text-sm text-muted-foreground tabular-nums">{formatPhone(c.phone)}</span>}
                </span>
                <span className="flex flex-col items-end gap-1">
                  {c.allergies && <Badge tone="danger">{t("profile.allergies")}</Badge>}
                  {c.memberBp > 0 && <Badge tone="accent">{t("customers.member")}</Badge>}
                </span>
              </button>
              {c.phone && (
                <Button asChild variant="ghost" size="icon">
                  <a href={`tel:${c.phone}`} aria-label={`${t("public.call")} ${c.name || formatPhone(c.phone)}`}><Phone aria-hidden /></a>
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
  const notify = useNotify();
  const [name, setName] = useState(customer.name);
  const [phone, setPhone] = useState(formatPhone(customer.phone ?? ""));
  const [notes, setNotes] = useState(customer.notes ?? "");
  const [consent, setConsent] = useState(customer.consent);
  const [error, setError] = useState("");
  return (
    <Sheet title={customer.name || formatPhone(customer.phone ?? "") || t("customers.add")} onClose={onClose}>
      {customer.allergies && <p role="note" className="rounded-md border border-destructive p-2 font-medium">{t("profile.allergies")}: {customer.allergies}</p>}
      {saved && online && <Button asChild variant="outline"><a href={`/customers/${customer.id}`}>{t("profile.open")}</a></Button>}
      <form
        noValidate
        className="flex flex-col gap-3"
        onSubmit={async (e) => {
          e.preventDefault();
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
          notify(t("toast.customer"));
          onClose();
        }}
      >
      <Field label={t("booking.phone")} name="phone" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
      <Field label={t("booking.customerName")} name="name" value={name} onChange={(e) => setName(e.target.value)} />
      <TextArea label={t("customers.notes")} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} />
      <CheckField label={t("customers.consent")} checked={consent} onChange={(e) => setConsent(e.target.checked)} />
      <SheetFooter>
        {error && <p role="alert" className="text-destructive">{error}</p>}
        <Button type="submit" size="lg">{t("common.save")}</Button>
      </SheetFooter>
      </form>
      {extra}
    </Sheet>
  );
}
