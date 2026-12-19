import { afterAll, describe, expect, it, vi } from "vitest";

vi.stubEnv("GOOGLE_CLIENT_ID", "test-client.apps.googleusercontent.com");
vi.stubEnv("GOOGLE_CLIENT_SECRET", "test-secret");
const { auth, googleEnabled } = await import("@/domain/auth");

afterAll(() => vi.unstubAllEnvs());

describe("sign in with Google", () => {
  it("sends the browser to Google with our callback", async () => {
    expect(googleEnabled).toBe(true);
    const res = await auth.api.signInSocial({ body: { provider: "google", callbackURL: "/today", disableRedirect: true } });
    const url = new URL(res.url!);
    expect(url.hostname).toBe("accounts.google.com");
    expect(url.searchParams.get("redirect_uri")).toMatch(/\/api\/auth\/callback\/google$/);
    expect(url.searchParams.get("scope")?.split(" ").sort()).toEqual(["email", "openid", "profile"]);
  });
});
