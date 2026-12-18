export const THEMES = {
  classic: { background: "#fafaf9", foreground: "#1c1917", card: "#ffffff", muted: "#57534e", border: "#e7e5e4" },
  noir: { background: "#111113", foreground: "#f4f4f5", card: "#1c1c20", muted: "#b4b4bd", border: "#323238" },
  blush: { background: "#fff5f6", foreground: "#3b1620", card: "#ffffff", muted: "#7a4a57", border: "#f3d9de" },
  sand: { background: "#f6f0e6", foreground: "#33281c", card: "#fffaf2", muted: "#6d5c48", border: "#e2d6c2" },
} as const;
export type ThemeName = keyof typeof THEMES;

export const SECTIONS = ["services", "gallery", "team", "hours", "location"] as const;
export type SectionName = (typeof SECTIONS)[number];

function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m) as [number, number];
  return (x + 0.05) / (y + 0.05);
};

/** Black or white, whichever reads better on the accent. One of them always passes AA. */
export const onAccent = (accent: string) => (contrast(accent, "#ffffff") >= contrast(accent, "#000000") ? "#ffffff" : "#000000");

/** CSS variables that restyle every component inside the public pages. */
export function themeVars(theme: ThemeName, accent: string): Record<string, string> {
  const t = THEMES[theme] ?? THEMES.classic;
  // Accent used as text must stand out from the page; otherwise use the text colour.
  const readable = contrast(accent, t.background) >= 4.5 ? accent : t.foreground;
  return {
    "--background": t.background, "--foreground": t.foreground, "--card": t.card, "--card-foreground": t.foreground,
    "--secondary": t.border, "--secondary-foreground": t.foreground, "--accent": t.border, "--accent-foreground": t.foreground,
    "--muted-foreground": t.muted, "--border": t.border, "--input": t.muted,
    "--primary": accent, "--primary-foreground": onAccent(accent), "--ring": accent, "--accent-text": readable,
  };
}
