import { afterEach, describe, expect, it, vi } from "vitest";
import { emailAvailable } from "@/providers/messaging";

afterEach(() => vi.unstubAllEnvs());

describe("whether an email code can be delivered", () => {
  it("is false on a live server with no email provider", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ALLOW_FAKE_PROVIDERS", "");
    vi.stubEnv("MESSAGING_PROVIDER", "textlk");
    expect(emailAvailable()).toBe(false);
    vi.stubEnv("MESSAGING_PROVIDER", "fake");
    expect(emailAvailable()).toBe(false);
  });

  it("is true with the test inbox in development", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("MESSAGING_PROVIDER", "fake");
    expect(emailAvailable()).toBe(true);
  });
});
