import { depositNotice } from "@/domain/deposits";
import { planNotice } from "@/domain/subscriptions";

/** PayHere's notify_url. No session: the signature in the body is checked. */
export async function POST(request: Request) {
  const data = await request.formData().catch(() => null);
  if (!data) return new Response("Bad request", { status: 400 });
  const form = Object.fromEntries([...data].map(([k, v]) => [k, String(v)]));
  const ok = (await depositNotice(form)) || (await planNotice(form));
  return new Response(ok ? "OK" : "Ignored", { status: ok ? 200 : 400 });
}
