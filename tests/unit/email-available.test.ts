import { afterEach, describe, expect, it, vi } from "vitest";
import { emailAvailable, smsAvailable } from "@/providers/messaging";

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

describe("whether an SMS code can be delivered", () => {
  it("needs the platform's own key and sender on a live server", () => {
    vi.stubEnv("MESSAGING_PROVIDER", "textlk");
    vi.stubEnv("PLATFORM_SMS_API_KEY", "");
    vi.stubEnv("PLATFORM_SMS_SENDER_ID", "");
    expect(smsAvailable()).toBe(false);
    vi.stubEnv("PLATFORM_SMS_API_KEY", "test-key");
    vi.stubEnv("PLATFORM_SMS_SENDER_ID", "Salon");
    expect(smsAvailable()).toBe(true);
  });
});
