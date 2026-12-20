"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { uuidv7 } from "@/lib/uuid";
import { applyOp } from "./apply";
import { idbClear, idbGet, idbSet } from "./idb";
import type { Op, OpBody, OpResult, Snapshot } from "./types";

type Failed = Op & { error: string };
type Saved = {
  userId: string; snapshot: Snapshot | null; queue: Op[]; failed: Failed[]; branchId?: string;
  deviceId?: string; billCounter?: number; syncedAt?: string;
};

type Store = {
  /** Server copy with unconfirmed changes applied. Null until first load. */
  data: Snapshot | null;
  state: "loading" | "ready" | "error";
  online: boolean;
  pending: number;
  failed: Failed[];
  branchId: string;
  setBranchId(id: string): void;
  /** Records a change; resolves with the server's answer if it was reachable. */
  dispatch(op: OpBody): Promise<OpResult | null>;
  discard(opId: string): void;
  refresh(): Promise<void>;
  /** The next bill number for this device; works offline. */
  nextBillNumber(branchName: string): string;
  syncedAt?: string;
};

const Ctx = createContext<Store | null>(null);

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore outside DataProvider");
  return s;
}

export async function clearOfflineData() {
  await idbClear();
  if ("caches" in window) await Promise.all((await caches.keys()).map((k) => caches.delete(k)));
}

export function DataProvider({ userId, children }: { userId: string; children: React.ReactNode }) {
  const [saved, setSaved] = useState<Saved>({ userId, snapshot: null, queue: [], failed: [] });
  const [state, setState] = useState<Store["state"]>("loading");
  const [online, setOnline] = useState(true);
  // Changes still being written to the device. Counted as waiting, never as saved.
  const [writing, setWriting] = useState(0);
  // The ref is the source of truth for async work; state drives rendering.
  const ref = useRef(saved);
  const loaded = useRef(false);
  const flushing = useRef<Promise<OpResult[]> | null>(null);

  /** Changes what is held and writes it to the device. A full or blocked store must not stop the counter. */
  const persist = useCallback((change: (s: Saved) => Saved) => {
    ref.current = change(ref.current);
    return idbSet("state", ref.current).then(() => {}, () => {});
  }, []);
  const update = useCallback((change: (s: Saved) => Saved) => {
    void persist(change);
    setSaved(ref.current);
  }, [persist]);

  const pull = useCallback(async () => {
    try {
      if (!ref.current.deviceId) update((s) => ({ ...s, deviceId: uuidv7() }));
      const res = await fetch(`/api/snapshot?device=${ref.current.deviceId}`, { cache: "no-store" });
      if (res.status === 401) return window.location.assign("/sign-in");
      if (!res.ok) throw new Error(String(res.status));
      const snapshot = (await res.json()) as Snapshot;
      update((s) => ({ ...s, snapshot, syncedAt: new Date().toISOString() }));
      setOnline(true);
      setState("ready");
    } catch {
      setOnline(false);
      setState(ref.current.snapshot ? "ready" : "error");
    }
  }, [update]);

  const send = useCallback(async (): Promise<OpResult[]> => {
    const results: OpResult[] = [];
    while (ref.current.queue.length) {
      const batch = ref.current.queue.slice(0, 50);
      let res: Response;
      try {
        res = await fetch("/api/ops", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ops: batch }) });
      } catch {
        setOnline(false);
        break;
      }
      // A server or session problem: keep the queue and try again later.
      if (!res.ok) break;
      const body = (await res.json()) as { results: OpResult[] };
      results.push(...body.results);
      // Fetch the new server copy before dropping the local changes, so nothing flickers.
      await pull();
      update((s) => ({
        ...s,
        queue: s.queue.filter((q) => !body.results.some((r) => r.opId === q.opId)),
        failed: [...s.failed, ...batch.flatMap((op) => {
          const r = body.results.find((x) => x.opId === op.opId);
          return r && !r.ok ? [{ ...op, error: r.error ?? "invalid" }] : [];
        })],
      }));
    }
    return results;
  }, [pull, update]);

  /** One sender at a time, so operations stay in order. */
  const flush = useCallback(async (): Promise<OpResult[]> => {
    while (flushing.current) await flushing.current;
    flushing.current = send().finally(() => (flushing.current = null));
    return flushing.current;
  }, [send]);

  const refresh = useCallback(async () => {
    await flush();
    await pull();
  }, [flush, pull]);

  useEffect(() => {
    let stopped = false;
    void (async () => {
      const stored = await idbGet<Saved>("state").catch(() => undefined);
      if (stopped) return;
      // Data belongs to one account. Another user's is removed, not shown.
      if (stored && stored.userId !== userId) await clearOfflineData();
      else if (stored) {
        ref.current = stored;
        setSaved(stored);
        if (stored.snapshot) setState("ready");
      }
      ref.current = { ...ref.current, userId };
      loaded.current = true;
      await refresh();
    })();
    const onOnline = () => void refresh();
    const onOffline = () => setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    const timer = window.setInterval(() => loaded.current && document.visibilityState === "visible" && void refresh(), 30_000);
    return () => {
      stopped = true;
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.clearInterval(timer);
    };
  }, [userId, refresh]);

  const dispatch = useCallback(async (body: OpBody) => {
    const op = { ...body, opId: uuidv7(), at: new Date().toISOString() } as Op;
    // Shown only once it is on the device: "Bill saved" must survive the power going that instant.
    setWriting((n) => n + 1);
    await persist((s) => ({ ...s, queue: [...s.queue, op] }));
    setWriting((n) => n - 1);
    setSaved(ref.current);
    const results = await flush();
    return results.find((r) => r.opId === op.opId) ?? null;
  }, [flush, persist]);

  const data = useMemo(() => (saved.snapshot ? saved.queue.reduce(applyOp, saved.snapshot) : null), [saved]);
  const branches = data?.branches ?? [];
  const branchId = branches.find((b) => b.id === saved.branchId)?.id ?? branches[0]?.id ?? "";

  const value: Store = {
    data, state, online, branchId,
    pending: saved.queue.length + writing,
    failed: saved.failed,
    setBranchId: (id) => update((s) => ({ ...s, branchId: id })),
    dispatch,
    syncedAt: saved.syncedAt,
    nextBillNumber: (branchName) => {
      const n = (ref.current.billCounter ?? 0) + 1;
      update((s) => ({ ...s, billCounter: n }));
      const prefix = branchName.replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase() || "BR";
      return `${prefix}-${ref.current.snapshot?.deviceCode || "X"}-${String(n).padStart(5, "0")}`;
    },
    discard: (opId) => update((s) => ({ ...s, failed: s.failed.filter((f) => f.opId !== opId) })),
    refresh,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
