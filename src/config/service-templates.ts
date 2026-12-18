// Starting points only: salons edit names, times and prices. Prices are in rupees.
export type TemplateService = { en: string; si: string; ta: string; minutes: number; rupees: number; from?: boolean; processing?: number; finish?: number };
export type Template = { categories: { en: string; si: string; ta: string; services: TemplateService[] }[] };

const s = (en: string, si: string, ta: string, minutes: number, rupees: number, extra: Partial<TemplateService> = {}): TemplateService =>
  ({ en, si, ta, minutes, rupees, ...extra });

const hair = { en: "Hair", si: "හිසකෙස්", ta: "தலைமுடி" };

const gents: Template = {
  categories: [
    { ...hair, services: [
      s("Gents haircut", "පිරිමි කොණ්ඩා කැපීම", "ஆண்கள் முடி வெட்டு", 30, 800),
      s("Boys haircut", "පිරිමි ළමා කොණ්ඩා කැපීම", "சிறுவர் முடி வெட்டு", 30, 600),
      s("Hair colour (gents)", "කොණ්ඩා වර්ණ ගැන්වීම (පිරිමි)", "முடி நிறமூட்டல் (ஆண்கள்)", 15, 1500, { processing: 25, finish: 15, from: true }),
    ] },
    { en: "Beard", si: "රැවුල", ta: "தாடி", services: [
      s("Beard trim", "රැවුල හැඩ ගැන්වීම", "தாடி திருத்தம்", 15, 400),
      s("Shave", "රැවුල බෑම", "சவரம்", 20, 500),
    ] },
  ],
};

const ladies: Template = {
  categories: [
    { ...hair, services: [
      s("Ladies haircut", "කාන්තා කොණ්ඩා කැපීම", "பெண்கள் முடி வெட்டு", 45, 1500, { from: true }),
      s("Blow dry", "බ්ලෝ ඩ්‍රයි", "ப்ளோ ட்ரை", 30, 1200, { from: true }),
      s("Hair colour", "කොණ්ඩා වර්ණ ගැන්වීම", "முடி நிறமூட்டல்", 30, 5000, { processing: 40, finish: 30, from: true }),
      s("Hair rebonding", "කොණ්ඩා රීබොන්ඩින්", "முடி ரீபாண்டிங்", 90, 9000, { processing: 45, finish: 60, from: true }),
    ] },
    { en: "Skin and nails", si: "සම සහ නියපොතු", ta: "சருமம் மற்றும் நகம்", services: [
      s("Facial", "ෆේෂල්", "ஃபேஷியல்", 60, 3500, { from: true }),
      s("Eyebrow threading", "ඇහිබැම හැඩ ගැන්වීම", "புருவத் திரெடிங்", 15, 300),
      s("Manicure", "මැනිකියුර්", "மேனிக்யூர்", 45, 1800),
      s("Pedicure", "පෙඩිකියුර්", "பெடிக்யூர்", 60, 2500),
    ] },
  ],
};

const unisex: Template = { categories: [
  { ...hair, services: [...gents.categories[0]!.services, ...ladies.categories[0]!.services] },
  gents.categories[1]!,
  ladies.categories[1]!,
] };

const bridal: Template = {
  categories: [
    { en: "Bridal", si: "මනාලිය", ta: "மணப்பெண்", services: [
      s("Bridal dressing", "මනාලිය හැඩ ගැන්වීම", "மணப்பெண் அலங்காரம்", 180, 35000, { from: true }),
      s("Homecoming dressing", "හෝම්කමිං හැඩ ගැන්වීම", "ஹோம்கமிங் அலங்காரம்", 150, 25000, { from: true }),
      s("Engagement dressing", "විවාහ ගිවිසගැනීමේ හැඩ ගැන්වීම", "நிச்சயதார்த்த அலங்காரம்", 120, 18000, { from: true }),
      s("Bridesmaid dressing", "නිළියන් හැඩ ගැන්වීම", "மணத்தோழி அலங்காரம்", 60, 5000, { from: true }),
      s("Saree draping", "සාරි ඇන්දවීම", "சேலை கட்டுதல்", 30, 1500),
      s("Bridal trial", "මනාලිය අත්හදා බැලීම", "மணப்பெண் ஒத்திகை", 120, 8000),
    ] },
  ],
};

export const serviceTemplates = { gents, ladies, unisex, bridal } as const;
export type TemplateKey = keyof typeof serviceTemplates;
export const templateKeys = Object.keys(serviceTemplates) as TemplateKey[];
