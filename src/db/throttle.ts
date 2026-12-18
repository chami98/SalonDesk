import { prisma } from "./client";

/** Fixed-window counter. Returns false once `max` is exceeded in the window. */
export async function allow(key: string, max: number, windowSeconds: number): Promise<boolean> {
  const rows = await prisma.$queryRaw<{ count: number }[]>`
    INSERT INTO "Throttle" (key, count, "windowStart") VALUES (${key}, 1, now())
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN "Throttle"."windowStart" < now() - make_interval(secs => ${windowSeconds})
                   THEN 1 ELSE "Throttle".count + 1 END,
      "windowStart" = CASE WHEN "Throttle"."windowStart" < now() - make_interval(secs => ${windowSeconds})
                   THEN now() ELSE "Throttle"."windowStart" END
    RETURNING count`;
  return (rows[0]?.count ?? max + 1) <= max;
}
