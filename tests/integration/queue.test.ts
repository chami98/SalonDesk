import { describe, expect, it } from "vitest";
import { db } from "@/db";
import { joinQueue, moveInQueue, queuePage, tvBoard, tvToken } from "@/domain/queue";
import { colomboDate } from "@/lib/time";
import { newSalon } from "./helpers";

describe("queue", () => {
  it("numbers walk-ins and shows only first names on the signed TV page", async () => {
    const salon = await newSalon("Queue");
    const other = await newSalon("Next door");
    const branch = await db.forContext(salon.ctx, (tx) => tx.branch.findFirstOrThrow());
    const base = { branchId: branch.id, kind: "queue" as const, date: colomboDate(), phone: "", serviceId: null, staffId: null };
    await Promise.all(["Kamal Perera", "Sunil Silva"].map((name) => joinQueue(salon, { ...base, name })));
    const { queue, tv } = await queuePage(salon);
    expect(queue.map((e) => e.number)).toEqual([1, 2]);
    await moveInQueue(salon, queue[0]!.id, "serving");
    const board = await tvBoard(tv);
    expect(board?.serving).toEqual([{ number: 1, name: queue[0]!.name.split(" ")[0] }]);
    expect(board?.waiting).toHaveLength(1);

    expect(await tvBoard(tv.slice(0, -1) + (tv.endsWith("a") ? "b" : "a"))).toBeNull();
    expect(await tvBoard(tvToken(other.ctx.tenantId, branch.id))).toBeNull();
    await expect(moveInQueue(other, queue[0]!.id, "done")).rejects.toThrow("notFound");
    await expect(joinQueue(other, { ...base, name: "x" })).rejects.toThrow("notFound");
  });
});
