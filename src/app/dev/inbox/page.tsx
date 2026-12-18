import { notFound } from "next/navigation";
import { identityDb } from "@/db";

export const dynamic = "force-dynamic";

/** Messages "sent" by the fake providers. Never available in production. */
export default async function DevInbox() {
  // A production build shows it only when explicitly allowed, for local testing.
  const allowed = process.env.NODE_ENV !== "production" || process.env.ALLOW_FAKE_PROVIDERS === "true";
  if (!allowed || process.env.MESSAGING_PROVIDER !== "fake") notFound();
  const messages = await identityDb.devMessage.findMany({ orderBy: { createdAt: "desc" }, take: 30 });
  return (
    <main className="mx-auto max-w-lg p-4">
      <h1 className="mb-4 text-2xl font-semibold">Dev inbox</h1>
      {messages.length === 0 && <p>No messages yet. Request a sign-in code, then refresh.</p>}
      <ul className="flex flex-col gap-3">
        {messages.map((m) => (
          <li key={m.id} className="rounded-xl border p-3">
            <p className="text-sm text-muted-foreground">{m.channel} → {m.recipient}</p>
            <p className="whitespace-pre-line">{m.body}</p>
          </li>
        ))}
      </ul>
    </main>
  );
}
