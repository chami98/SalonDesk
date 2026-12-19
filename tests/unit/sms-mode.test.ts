import { afterEach, describe, expect, it, vi } from "vitest";
import { usesFake } from "@/providers/sms-gateways";

afterEach(() => vi.unstubAllEnvs());

describe("which SMS really send", () => {
  it("sends nothing in test mode", () => {
    vi.stubEnv("MESSAGING_PROVIDER", "fake");
    vi.stubEnv("SALON_SMS_LIVE", "false");
    expect([usesFake(true), usesFake(false)]).toEqual([true, true]);
  });

  it("sends only the salon's own SMS when switched on", () => {
    vi.stubEnv("MESSAGING_PROVIDER", "fake");
    vi.stubEnv("SALON_SMS_LIVE", "true");
    expect([usesFake(true), usesFake(false)]).toEqual([false, true]);
  });
});
