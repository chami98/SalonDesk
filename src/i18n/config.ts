export const locales = ["en", "si", "ta"] as const;
export type Locale = (typeof locales)[number];
export const LOCALE_COOKIE = "locale";
export const localeNames: Record<Locale, string> = { en: "English", si: "සිංහල", ta: "தமிழ்" };

export function toLocale(value: string | undefined): Locale {
  return locales.find((l) => l === value) ?? "en";
}
