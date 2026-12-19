import { afterEach, describe, expect, it, vi } from "vitest";
import { storage } from "@/providers/storage";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function bucket(status: number, body = "") {
  const calls: { url: string; init: RequestInit }[] = [];
  vi.stubEnv("SUPABASE_URL", "https://ref.supabase.co/");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test-key");
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(body, { status });
  });
  return calls;
}

describe("uploads in Supabase Storage", () => {
  it("writes to the private bucket, replacing an old copy", async () => {
    const calls = bucket(200);
    await storage.put("t/a", new Uint8Array([1]));
    expect(calls[0]!.url).toBe("https://ref.supabase.co/storage/v1/object/uploads/t/a");
    expect(calls[0]!.init.headers).toMatchObject({ authorization: "Bearer test-key", "x-upsert": "true" });
  });

  it("reads a missing file as nothing and accepts deleting it again", async () => {
    bucket(400, '{"error":"not_found"}');
    expect(await storage.get("t/a")).toBeNull();
    await expect(storage.remove("t/a")).resolves.toBeUndefined();
  });

  it("does not hide a failed upload or delete", async () => {
    bucket(500);
    await expect(storage.put("t/a", new Uint8Array([1]))).rejects.toThrow("500");
    await expect(storage.remove("t/a")).rejects.toThrow("500");
  });
});
