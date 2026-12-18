import { db } from "@/db";

export type PublicSalon = {
  name: string;
  phone: string | null;
  branches: { id: string; name: string; city: string | null; address: string | null; phone: string | null; mapUrl: string | null }[];
};

/** The one path for visitors who are not signed in. */
export async function findPublicSalon(slug: string): Promise<PublicSalon | null> {
  const rows = await db.anonymous((tx) => tx.$queryRaw<{ salon: PublicSalon | null }[]>`SELECT public_salon(${slug}) AS salon`);
  return rows[0]?.salon ?? null;
}
