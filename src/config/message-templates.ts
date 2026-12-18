export const TEMPLATE_KINDS = ["booking_confirmation", "booking_reminder", "receipt", "deposit_received", "feedback_request", "rebooking", "birthday", "daily_summary"] as const;
export type TemplateKind = (typeof TEMPLATE_KINDS)[number];
export const LANGUAGES = ["en", "si", "ta"] as const;
export type Language = (typeof LANGUAGES)[number];

export const PLACEHOLDERS: Record<TemplateKind, string[]> = {
  booking_confirmation: ["salon", "date", "time", "link"],
  booking_reminder: ["salon", "name", "date", "time"],
  receipt: ["salon", "bill", "total", "balance"],
  deposit_received: ["salon", "total", "date", "time"],
  feedback_request: ["salon", "link"],
  rebooking: ["salon", "name", "link"],
  birthday: ["salon", "name"],
  daily_summary: ["salon", "bills", "total", "tomorrow"],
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
  feedback_request: {
    en: "{salon}: how was your visit? {link}",
    si: "{salon}: ඔබේ පැමිණීම කොහොමද? {link}",
    ta: "{salon}: உங்கள் வருகை எப்படி இருந்தது? {link}",
  },
  rebooking: {
    en: "{salon}: {name}, time for your next visit? Book: {link}",
    si: "{salon}: {name}, නැවත පැමිණීමට කාලයද? වෙන් කරන්න: {link}",
    ta: "{salon}: {name}, மீண்டும் வர நேரமா? பதிவு: {link}",
  },
  birthday: {
    en: "{salon}: happy birthday {name}! We hope to see you soon.",
    si: "{salon}: සුබ උපන්දිනයක් {name}! ඉක්මනින් හමුවෙමු.",
    ta: "{salon}: பிறந்தநாள் வாழ்த்துக்கள் {name}! விரைவில் சந்திப்போம்.",
  },
  daily_summary: {
    en: "{salon} today: {bills} bills, {total} received. {tomorrow} bookings tomorrow.",
    si: "{salon} අද: බිල් {bills}, ලැබීම් {total}. හෙට වෙන්කිරීම් {tomorrow}.",
    ta: "{salon} இன்று: பில் {bills}, வரவு {total}. நாளை முன்பதிவு {tomorrow}.",
  },
};
