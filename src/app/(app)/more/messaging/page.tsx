import { getLocale, getTranslations } from "next-intl/server";
import { connectAction, disconnectAction, disconnectWhatsAppAction, preferencesAction, templateAction, whatsAppAction } from "@/app/_actions/messaging";
import { DEFAULT_TEMPLATES, LANGUAGES, PLACEHOLDERS, TEMPLATE_KINDS, type Language } from "@/config/message-templates";
import { db } from "@/db";
import { platformUsage, smsBalance } from "@/domain/messaging";
import { requireWorkspace } from "@/domain/session";
import { timeLabel } from "@/lib/time";
import { Badge, Disclosure, Field, PageTitle, Section, SelectField, TextArea } from "@/ui/fields";
import { ActionButton, ActionForm } from "@/ui/form";
import { formatDate } from "@/lib/format";

const NAMES: Record<Language, string> = { en: "English", si: "සිංහල", ta: "தமிழ்" };

export default async function MessagingPage() {
  const workspace = await requireWorkspace("salon.manage");
  const t = await getTranslations();
  const locale = (await getLocale()) as Language;
  const data = await db.forContext(workspace.ctx, async (tx) => ({
    settings: await tx.messagingSettings.findUnique({ where: { tenantId: workspace.ctx.tenantId } }),
    templates: await tx.messageTemplate.findMany(),
    log: await tx.messageLog.findMany({ orderBy: { createdAt: "desc" }, take: 30 }),
    usage: await platformUsage(tx, workspace.ctx.tenantId),
  }));
  const s = data.settings;
  const balance = s?.provider ? await smsBalance(workspace) : null;
  const language = (s?.language ?? locale) as Language;

  return (
    <div className="flex flex-col gap-4">
      <PageTitle>{t("more.messaging")}</PageTitle>
      <Section title={t("sms.account")}>
        {s?.provider ? (
          <>
            <p role="status">{t("sms.connected", { provider: s.provider === "textlk" ? "Text.lk" : "Notify.lk", sender: s.senderId ?? "" })}</p>
            <p>{balance === null ? t("sms.noBalance") : t("sms.balance", { amount: balance.toFixed(2) })}</p>
            <ActionButton confirm={t("sms.confirmDisconnect")} action={disconnectAction}>{t("sms.disconnect")}</ActionButton>
          </>
        ) : (
          <p>{t("sms.platform", data.usage)}</p>
        )}
        <Disclosure summary={t("sms.connect")}>
          <ActionForm action={connectAction} submit={t("sms.testAndSave")}>
            <SelectField label={t("sms.provider")} name="provider" options={[{ value: "textlk", label: "Text.lk" }, { value: "notifylk", label: "Notify.lk" }]} />
            <Field label={t("sms.senderId")} name="senderId" required minLength={3} maxLength={11} />
            <Field label={t("sms.apiKey")} name="apiKey" type="password" autoComplete="off" required />
            <Field label={t("sms.userId")} name="userId" autoComplete="off" />
            <Field label={t("sms.testPhone")} name="testPhone" inputMode="tel" required />
          </ActionForm>
        </Disclosure>
      </Section>

      <Section title={t("sms.settings")}>
        <ActionForm action={preferencesAction} submit={t("common.save")}>
          <SelectField label={t("sms.language")} name="language" defaultValue={language} options={LANGUAGES.map((l) => ({ value: l, label: NAMES[l] }))} />
          <Field label={t("sms.reminderHours")} name="reminderHours" type="number" min={0} max={168} required defaultValue={s?.reminderHours ?? 24} />
          <Field label={t("sms.price")} name="price" type="number" min={0} step="0.01" required defaultValue={(s?.centsPerSegment ?? 100) / 100} />
        </ActionForm>
      </Section>

      <Section title={t("sms.templates")}>
        {TEMPLATE_KINDS.map((kind) => (
          <Disclosure key={kind} summary={t(`sms.kind.${kind}`)}>
            <p className="text-sm text-muted-foreground">{t("sms.words")}: {PLACEHOLDERS[kind].map((p) => `{${p}}`).join(" ")}</p>
            {LANGUAGES.map((l) => (
              <ActionForm key={l} action={templateAction.bind(null, kind, l)} submit={`${t("common.save")} · ${NAMES[l]}`}>
                <TextArea label={NAMES[l]} name="body" lang={l} maxLength={600}
                  defaultValue={data.templates.find((x) => x.kind === kind && x.language === l)?.body ?? DEFAULT_TEMPLATES[kind][l]} />
              </ActionForm>
            ))}
          </Disclosure>
        ))}
      </Section>

      <Section title={t("whatsapp.title")}>
        <p className="text-sm text-muted-foreground">{t("whatsapp.intro")}</p>
        {s?.waSecret && (
          <>
            <p role="status">{t("whatsapp.connected")}</p>
            <ActionButton confirm={t("sms.confirmDisconnect")} action={disconnectWhatsAppAction}>{t("sms.disconnect")}</ActionButton>
          </>
        )}
        <Disclosure summary={t("whatsapp.connect")}>
          <ActionForm action={whatsAppAction} submit={t("common.save")}>
            <Field label={t("whatsapp.phoneId")} name="phoneNumberId" inputMode="numeric" required defaultValue={s?.waPhoneNumberId ?? ""} />
            <Field label={t("whatsapp.token")} name="token" type="password" autoComplete="off" hint={s?.waSecret ? t("deposit.secretSaved") : undefined} />
            {TEMPLATE_KINDS.map((kind) => (
              <Field key={kind} label={t("whatsapp.templateFor", { kind: t(`sms.kind.${kind}`) })} name={`wa_${kind}`} pattern="[a-z0-9_]*"
                hint={PLACEHOLDERS[kind].map((p, i) => `{{${i + 1}}} = ${p}`).join(", ")}
                defaultValue={(s?.waTemplates as Record<string, string> | null)?.[kind] ?? ""} />
            ))}
          </ActionForm>
        </Disclosure>
      </Section>

      <Section title={t("sms.log")}>
        {data.log.length === 0 && <p>{t("sms.noLog")}</p>}
        <ul className="divide-y">
          {data.log.map((m) => (
            <li key={m.id} className="flex flex-col py-2">
              <span className="flex items-center justify-between gap-2">
                <span className="font-medium">{m.recipient}</span>
                <span className="flex gap-1">{m.channel === "whatsapp" && <Badge>WhatsApp</Badge>}<Badge>{t(`sms.status.${m.status}`)}</Badge></span>
              </span>
              <span className="text-sm break-words">{m.body}</span>
              <span className="text-sm text-muted-foreground">
                {formatDate(m.createdAt, locale)} {timeLabel(m.createdAt)} · {t("sms.parts", { n: m.segments })}
                {m.error && ` · ${m.error === "cap" ? t("sms.capReached") : m.error}`}
              </span>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}
