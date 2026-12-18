import { db } from "@/db";
import { storage } from "@/providers/storage";
import { DomainError } from "./errors";
import { authorize, type Actor } from "./permissions";

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

/** Trusts the file's first bytes, not its name or declared type. SVG is refused. */
export function imageType(b: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  const ascii = (from: number, to: number) => String.fromCharCode(...b.slice(from, to));
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  return null;
}

export async function saveImage(actor: Actor, bytes: Uint8Array): Promise<string> {
  authorize(actor, "salon.manage");
  const mime = imageType(bytes);
  if (!mime || bytes.length > MAX_IMAGE_BYTES) throw new DomainError("invalid");
  const tenantId = actor.ctx.tenantId;
  return db.forContext(actor.ctx, async (tx) => {
    if ((await tx.mediaAsset.count()) >= 60) throw new DomainError("tooMany");
    const asset = await tx.mediaAsset.create({ data: { tenantId, mime, size: bytes.length } });
    await storage.put(`${tenantId}/${asset.id}`, bytes);
    return asset.id;
  });
}

export async function readImage(id: string) {
  const [owner] = await db.anonymous((tx) =>
    tx.$queryRaw<{ tenant: string; mime: string }[]>`SELECT tenant_id::text AS tenant, mime FROM media_owner(${id}::uuid)`,
  );
  if (!owner) return null;
  const bytes = await storage.get(`${owner.tenant}/${id}`);
  return bytes ? { bytes, mime: owner.mime } : null;
}
