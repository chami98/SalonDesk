import { getTranslations } from "next-intl/server";
import { requireWorkspace } from "@/domain/session";
import { Section } from "@/ui/fields";
import { AddMethod } from "./methods";
import { PinSettings } from "@/ui/pwa/pin-settings";
import { TotpSettings } from "./totp";

export default async function SecurityPage() {
  const { user } = await requireWorkspace();
  const t = await getTranslations("more");
  const t2 = await getTranslations();
  const phone = user.phoneNumber;
  // Phone-only accounts carry a placeholder address.
  const email = user.email.endsWith("@phone.invalid") ? null : user.email;
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-3xl font-semibold">{t("security")}</h1>
      <Section title={t2("security.methods")}>
        {phone ? <p>{phone}</p> : <AddMethod kind="phone" />}
        {email ? <p className="break-all">{email}</p> : <AddMethod kind="email" />}
      </Section>
      <TotpSettings enabled={Boolean(user.totpEnabled)} />
      <PinSettings />
    </div>
  );
}
