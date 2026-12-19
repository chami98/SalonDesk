import { defineConfig, devices } from "@playwright/test";
import { pointAtTestDatabase } from "./tests/env";

pointAtTestDatabase();

// E2E_PORT lets the tests run while a dev server holds the default port.
const port = process.env.E2E_PORT ?? "3100";
const url = `http://localhost:${port}`;

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  use: { baseURL: url, trace: "retain-on-failure" },
  projects: [
    { name: "phone-360", use: { ...devices["Pixel 7"], viewport: { width: 360, height: 740 } } },
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
  ],
  webServer: {
    // A production build, because offline support only works the real way there.
    command: "node_modules/.bin/next build && exec node_modules/.bin/next start -p " + port,
    gracefulShutdown: { signal: "SIGTERM", timeout: 5000 },
    url: `${url}/sign-in`,
    // Never reuse a dev server: it would be writing to the development database.
    reuseExistingServer: false,
    env: { BETTER_AUTH_URL: url, DATABASE_URL: process.env.DATABASE_URL ?? "", MESSAGING_PROVIDER: "fake", SALON_SMS_LIVE: "false", SUPABASE_URL: "", GOOGLE_CLIENT_ID: "", ALLOW_FAKE_PROVIDERS: "true", PLATFORM_ADMIN_EMAILS: "admin@example.com", PLATFORM_BANK_DETAILS: "Test Bank 000-000" },
    timeout: 300_000,
  },
});
