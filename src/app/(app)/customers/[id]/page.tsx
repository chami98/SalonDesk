import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { referrerAction, sellPackageAction } from "@/app/_actions/loyalty";
import { formulaAction, profileAction, removePhotoAction } from "@/app/_actions/profile";
import { customerLoyalty } from "@/domain/loyalty";
import { formatLkr } from "@/domain/money";
import { customerProfile } from "@/domain/profile";
import { requireWorkspace } from "@/domain/session";
import { colomboDate, timeLabel } from "@/lib/time";
import { CheckField, PageTitle, Section, SelectField, TextArea } from "@/ui/fields";
import { ActionButton, ActionForm } from "@/ui/form";
import { PhotoUpload } from "./photos";

const numbers = (n: number) => [{ value: "", label: "—" }, ...Array.from({ length: n }, (_, i) => String(i + 1).padStart(2, "0")).map((v) => ({ value: v, label: v }))];

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const workspace = await requireWorkspace("customers.view");
  const found = await customerProfile(workspace, (await params).id);
  if (!found) notFound();
  const { customer, bills, upcoming } = found;
  const loyalty = await customerLoyalty(workspace, customer.id);
  const t = await getTranslations();

  return (
    <div className="flex flex-col gap-4">
      <PageTitle>{customer.name || customer.phone}</PageTitle>
      {customer.allergies && <p role="note" className="rounded-md border border-destructive p-2 font-medium">{t("profile.allergies")}: {customer.allergies}</p>}

      <Section title={t("profile.about")}>
        <ActionForm action={profileAction.bind(null, customer.id)} submit={t("common.save")}>
          <TextArea label={t("profile.preferences")} name="preferences" maxLength={1000} defaultValue={customer.preferences ?? ""} />
          <TextArea label={t("profile.allergies")} name="allergies" maxLength={500} defaultValue={customer.allergies ?? ""} />
          <div className="grid grid-cols-2 gap-2">
            <SelectField label={t("profile.birthDay")} name="birthDay" defaultValue={customer.birthday?.slice(3) ?? ""} options={numbers(31)} />
            <SelectField label={t("profile.birthMonth")} name="birthMonth" defaultValue={customer.birthday?.slice(0, 2) ?? ""} options={numbers(12)} />
          </div>
          <CheckField label={t("profile.photoConsent")} name="photoConsent" defaultChecked={Boolean(customer.photoConsentAt)} />
        </ActionForm>
      </Section>

      <Section title={t("more.loyalty")}>
        <p>{t("loyalty.has", { points: loyalty.points, value: "" })}</p>
        <ul className="divide-y">
          {loyalty.packages.map((x) => (
            <li key={x.id} className="py-2">
              {x.name} · {x.kind === "package" ? t("loyalty.left", { n: x.usesLeft }) : t("loyalty.memberDiscount", { percent: x.discountBp / 100 })} · {x.expiresOn.toISOString().slice(0, 10)}
            </li>
          ))}
        </ul>
        {loyalty.plans.length > 0 && (
          <ActionForm action={sellPackageAction.bind(null, customer.id)} submit={t("loyalty.sell")}>
            <SelectField label={t("loyalty.plans")} name="planId" options={loyalty.plans.map((x) => ({ value: x.id, label: `${x.name} · ${formatLkr(x.priceCents)}` }))} />
            <SelectField label={t("week.branch")} name="branchId" options={loyalty.branches.map((b) => ({ value: b.id, label: b.name }))} />
            <SelectField label={t("bill.method")} name="method" options={(["CASH", "CARD", "BANK", "QR"] as const).map((m) => ({ value: m, label: m === "QR" ? "LankaQR" : t(`receipt.${m.toLowerCase()}`) }))} />
          </ActionForm>
        )}
        <ActionForm action={referrerAction.bind(null, customer.id)} submit={t("common.save")}>
          <SelectField label={t("loyalty.referredBy")} name="referrerId" defaultValue={customer.referredById ?? ""}
            options={[{ value: "", label: "—" }, ...loyalty.others.map((o) => ({ value: o.id, label: `${o.name} ${o.phone}`.trim() }))]} />
        </ActionForm>
      </Section>

      <Section title={t("profile.formulas")}>
        <ul className="divide-y">
          {customer.formulas.map((f) => (
            <li key={f.id} className="py-2 whitespace-pre-line">
              <span className="block text-sm text-muted-foreground">{f.date.toISOString().slice(0, 10)}</span>
              {f.formula}
            </li>
          ))}
        </ul>
        <ActionForm action={formulaAction.bind(null, customer.id)} submit={t("common.add")} resetOnSuccess>
          <TextArea label={t("profile.newFormula")} name="formula" maxLength={500} required />
        </ActionForm>
      </Section>

      <Section title={t("profile.photos")}>
        {!customer.photoConsentAt ? (
          <p className="text-sm text-muted-foreground">{t("profile.needConsent")}</p>
        ) : (
          <>
            <ul className="grid grid-cols-2 gap-2">
              {customer.photos.map((p) => (
                <li key={p.id} className="flex flex-col gap-1">
                  {/* Private images behind sign-in; the image optimiser cannot fetch them. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/photos/${p.id}`} alt={`${t(`profile.${p.kind}`)} ${colomboDate(p.takenAt)}`} loading="lazy" className="aspect-square w-full rounded-md object-cover" />
                  <p className="text-sm">{t(`profile.${p.kind}`)} · {colomboDate(p.takenAt)}</p>
                  <ActionButton variant="ghost" confirm={t("common.confirmRemove")} action={removePhotoAction.bind(null, p.id)}>{t("common.remove")}</ActionButton>
                </li>
              ))}
            </ul>
            <PhotoUpload customerId={customer.id} />
          </>
        )}
      </Section>

      {upcoming.length > 0 && (
        <Section title={t("profile.upcoming")}>
          <ul className="divide-y">
            {upcoming.map((b) => (
              <li key={b.id} className="py-2">{colomboDate(b.startsAt)} {timeLabel(b.startsAt.toISOString())} · {b.items.map((i) => i.name).join(", ")}</li>
            ))}
          </ul>
        </Section>
      )}

      <Section title={t("profile.history")}>
        {bills.length === 0 && <p>{t("profile.noHistory")}</p>}
        <ul className="divide-y">
          {bills.map((b) => (
            <li key={b.id} className="flex justify-between gap-2 py-2">
              <span>
                {b.lines.map((l) => l.name).join(", ")}
                <span className="block text-sm text-muted-foreground">{b.businessDate.toISOString().slice(0, 10)} · {b.number}</span>
              </span>
              <span className="shrink-0">{formatLkr(b.totalCents)}</span>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}
