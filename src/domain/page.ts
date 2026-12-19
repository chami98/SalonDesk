import { z } from "zod";
import { db, type TenantContext } from "@/db";
import { themeNames } from "@/config/appearance";
import { PUBLIC_THEMES, SECTIONS } from "@/config/themes";
import { authorize, type Actor } from "./permissions";

// The editor sends null for a field that was never filled.
const optional = (max: number) => z.string().trim().max(max).nullable().transform((v) => v || null);
/** A handle or full https link; stored as typed, turned into a link at render time. */
const social = optional(200).refine((v) => !v || /^https:\/\/\S+$/.test(v) || /^@?[\w.]{1,60}$/.test(v));
const asset = z.uuid().nullable();

export const pageInput = z.object({
  theme: z.enum(PUBLIC_THEMES),
  accent: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  tagline: optional(120),
  about: optional(2000),
  logoId: asset,
  coverId: asset,
  galleryIds: z.array(z.uuid()).max(12),
  hidden: z.array(z.enum(SECTIONS)),
  instagram: social,
  facebook: social,
  tiktok: social,
  whatsapp: optional(20).refine((v) => !v || /^\+?[\d\s]{9,15}$/.test(v)),
});

export async function savePage(actor: Actor, input: z.input<typeof pageInput>) {
  authorize(actor, "salon.manage");
  const data = pageInput.parse(input);
  const tenantId = actor.ctx.tenantId;
  await db.forContext(actor.ctx, async (tx) => {
    // Only images this salon uploaded may be shown on its page.
    const ids = [data.logoId, data.coverId, ...data.galleryIds].filter((x): x is string => Boolean(x));
    const own = new Set((await tx.mediaAsset.findMany({ where: { id: { in: ids } } })).map((a) => a.id));
    const clean = {
      ...data,
      logoId: data.logoId && own.has(data.logoId) ? data.logoId : null,
      coverId: data.coverId && own.has(data.coverId) ? data.coverId : null,
      galleryIds: data.galleryIds.filter((id) => own.has(id)),
    };
    await tx.salonPage.upsert({ where: { tenantId }, create: { tenantId, ...clean }, update: clean });
  });
}

/** The salon's own logo, for the app's menu. Any member of the salon may see it. */
export async function salonLogo(ctx: TenantContext): Promise<string | null> {
  return db.forContext(ctx, async (tx) => (await tx.salonPage.findUnique({ where: { tenantId: ctx.tenantId }, select: { logoId: true } }))?.logoId ?? null);
}

/** The theme an owner or manager picks under Appearance is also the public page's. */
export async function setPageTheme(actor: Actor, input: string) {
  authorize(actor, "salon.manage");
  const choice = z.enum([...themeNames, "system"]).parse(input);
  // "Same as phone" cannot be followed for customers: back to the standard look, black and red.
  const theme = choice === "system" ? "bold" : choice;
  const tenantId = actor.ctx.tenantId;
  await db.forContext(actor.ctx, (tx) => tx.salonPage.upsert({ where: { tenantId }, create: { tenantId, theme }, update: { theme } }));
}
