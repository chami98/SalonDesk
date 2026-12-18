import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { db } from "@/db";
import { requireWorkspace } from "@/domain/session";
import en from "../../../messages/en.json";
import si from "../../../messages/si.json";
import ta from "../../../messages/ta.json";
import { PrintButton } from "./print-button";

/** A print-ready A4 poster for one branch, in all three languages at once. */
export default async function Poster({ searchParams }: { searchParams: Promise<{ b?: string }> }) {
  const { ctx } = await requireWorkspace("branch.manage");
  const { b } = await searchParams;
  const { tenant, branches } = await db.forContext(ctx, async (tx) => ({
    tenant: await tx.tenant.findUniqueOrThrow({ where: { id: ctx.tenantId } }),
    branches: await tx.branch.findMany({ where: { active: true }, orderBy: { createdAt: "asc" } }),
  }));
  const branch = branches.find((x) => x.id === b) ?? branches[0];
  if (!branch) notFound();
  const url = `${process.env.BETTER_AUTH_URL}/${tenant.slug}${branches.length > 1 ? `?b=${branch.id}` : ""}`;
  const svg = await QRCode.toString(url, { type: "svg", margin: 1 });
  return (
    <main className="mx-auto flex min-h-dvh max-w-[210mm] flex-col items-center justify-center gap-6 bg-white p-8 text-center text-black">
      <h1 className="text-5xl font-bold break-words">{tenant.name}</h1>
      {branches.length > 1 && <p className="text-2xl">{branch.name}</p>}
      <div className="w-full max-w-[120mm]" dangerouslySetInnerHTML={{ __html: svg }} />
      {[en, si, ta].map((m, i) => (
        <p key={i} className="text-2xl font-semibold">{m.public.scanToBook}</p>
      ))}
      <p className="text-lg break-all">{url}</p>
      <PrintButton />
    </main>
  );
}
