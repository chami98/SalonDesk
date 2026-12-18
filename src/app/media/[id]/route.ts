import { readImage } from "@/domain/media";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const image = /^[0-9a-f-]{36}$/.test(id) ? await readImage(id) : null;
  if (!image) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(image.bytes), {
    // An image never changes: a new upload gets a new id.
    headers: { "content-type": image.mime, "cache-control": "public, max-age=31536000, immutable", "content-security-policy": "default-src 'none'" },
  });
}
