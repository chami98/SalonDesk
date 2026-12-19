/** How dates and phone numbers are shown. Change a language's locale here. */
export const DISPLAY_LOCALES: Record<string, string> = { en: "en-GB", si: "si-LK", ta: "ta-LK" };

const TIME_ZONE = "Asia/Colombo";

/** "19 Dec 2026". A "YYYY-MM-DD" string is read as that calendar day. */
export function formatDate(value: Date | string, locale = "en"): string {
  const date = typeof value === "string" && value.length === 10 ? new Date(`${value}T12:00:00+05:30`) : new Date(value);
  return new Intl.DateTimeFormat(DISPLAY_LOCALES[locale] ?? locale, { timeZone: TIME_ZONE, day: "numeric", month: "short", year: "numeric" }).format(date);
}

/** A Sri Lankan mobile in E.164 as people say it: 077 123 4567. Anything else is left alone. */
export function formatPhone(phone: string): string {
  const m = /^\+94(\d{2})(\d{3})(\d{4})$/.exec(phone);
  return m ? `0${m[1]} ${m[2]} ${m[3]}` : phone;
}
