import { createHash, timingSafeEqual } from "node:crypto";
import { runOnce } from "../../../../worker/loop";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const digest = (s: string) => createHash("sha256").update(s).digest();

/** One pass of the background sender, for hosting where nothing stays running. */
export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET ?? "";
  const given = request.headers.get("authorization") ?? "";
  if (secret.length < 32 || !timingSafeEqual(digest(given), digest(`Bearer ${secret}`))) {
    return new Response(null, { status: 401 });
  }
  // Renewal and follow-up checks once an hour; both skip what was already sent.
  await runOnce(new Date().getUTCMinutes() === 30);
  return Response.json({ ok: true });
}
