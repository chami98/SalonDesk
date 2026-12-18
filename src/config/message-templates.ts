export const TEMPLATE_KINDS = ["booking_confirmation", "booking_reminder", "receipt", "deposit_received"] as const;
export type TemplateKind = (typeof TEMPLATE_KINDS)[number];
export const LANGUAGES = ["en", "si", "ta"] as const;
export type Language = (typeof LANGUAGES)[number];

export const PLACEHOLDERS: Record<TemplateKind, string[]> = {
  booking_confirmation: ["salon", "date", "time", "link"],
  booking_reminder: ["salon", "name", "date", "time"],
  receipt: ["salon", "bill", "total", "balance"],
  deposit_received: ["salon", "total", "date", "time"],
};

export const DEFAULT_TEMPLATES: Record<TemplateKind, Record<Language, string>> = {
  booking_confirmation: {
    en: "{salon}: booked {date} {time}. Change or cancel: {link}",
    si: "{salon}: {date} {time} වෙන් කරන ලදී. වෙනස් කිරීමට/අවලංගු කිරීමට: {link}",
    ta: "{salon}: {date} {time} பதிவு செய்யப்பட்டது. மாற்ற/ரத்துசெய்ய: {link}",
  },
  booking_reminder: {
    en: "{salon}: reminder, your appointment is on {date} at {time}. See you!",
    si: "{salon}: මතක් කිරීමයි, ඔබේ වේලාව {date} {time}. හමුවෙමු!",
    ta: "{salon}: நினைவூட்டல், உங்கள் நேரம் {date} {time}. சந்திப்போம்!",
  },
  receipt: {
    en: "{salon}: bill {bill}, total {total}. Balance {balance}. Thank you.",
    si: "{salon}: බිල {bill}, එකතුව {total}. ශේෂය {balance}. ස්තූතියි.",
    ta: "{salon}: பில் {bill}, மொத்தம் {total}. நிலுவை {balance}. நன்றி.",
  },
  deposit_received: {
    en: "{salon}: deposit {total} received. You are confirmed for {date} {time}.",
    si: "{salon}: තැන්පතු {total} ලැබුණි. {date} {time} වේලාව තහවුරුයි.",
    ta: "{salon}: முன்பணம் {total} கிடைத்தது. {date} {time} உறுதி செய்யப்பட்டது.",
  },
};
