// Starting points only: salons edit names, times and prices. Prices are in rupees.
export type TemplateService = { en: string; minutes: number; rupees: number; from?: boolean; processing?: number; finish?: number };
export type Template = { categories: { en: string; services: TemplateService[] }[] };

const s = (en: string, minutes: number, rupees: number, extra: Partial<TemplateService> = {}): TemplateService =>
  ({ en, minutes, rupees, ...extra });

const hair = { en: "Hair" };

const gents: Template = {
  categories: [
    { ...hair, services: [
      s("Gents haircut", 30, 800),
      s("Boys haircut", 30, 600),
      s("Hair colour (gents)", 15, 1500, { processing: 25, finish: 15, from: true }),
    ] },
    { en: "Beard", services: [
      s("Beard trim", 15, 400),
      s("Shave", 20, 500),
    ] },
  ],
};

const ladies: Template = {
  categories: [
    { ...hair, services: [
      s("Ladies haircut", 45, 1500, { from: true }),
      s("Blow dry", 30, 1200, { from: true }),
      s("Hair colour", 30, 5000, { processing: 40, finish: 30, from: true }),
      s("Hair rebonding", 90, 9000, { processing: 45, finish: 60, from: true }),
    ] },
    { en: "Skin and nails", services: [
      s("Facial", 60, 3500, { from: true }),
      s("Eyebrow threading", 15, 300),
      s("Manicure", 45, 1800),
      s("Pedicure", 60, 2500),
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
    { en: "Bridal", services: [
      s("Bridal dressing", 180, 35000, { from: true }),
      s("Homecoming dressing", 150, 25000, { from: true }),
      s("Engagement dressing", 120, 18000, { from: true }),
      s("Bridesmaid dressing", 60, 5000, { from: true }),
      s("Saree draping", 30, 1500),
      s("Bridal trial", 120, 8000),
    ] },
  ],
};

export const serviceTemplates = { gents, ladies, unisex, bridal } as const;
export type TemplateKey = keyof typeof serviceTemplates;
export const templateKeys = Object.keys(serviceTemplates) as TemplateKey[];
