import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import * as OTPAuth from "otpauth";
import { expectUsableLayout, signIn } from "./helpers";

const pages = ["/today", "/calendar", "/bill", "/customers", "/more", "/more/appearance", "/more/security"];

test("sign up, set up a salon, use every screen in three languages, then add 2FA", async ({ page }) => {
  const email = `${randomUUID()}@example.com`;
  await signIn(page, email);

  await expect(page).toHaveURL(/\/welcome/);
  await page.getByLabel("Your name").fill("Nimali");
  await page.getByLabel("Salon name").fill("Salon Araliya");
  await page.getByLabel("Branch name or town").fill("Kandy");
  await page.getByRole("button", { name: "Create salon" }).click();
  await expect(page).toHaveURL(/\/setup\/salon/);
  await page.goto("/today");
  await expect(page.getByText("Nothing booked yet")).toBeVisible();

  for (const language of ["සිංහල", "தமிழ்", "English"]) {
    await page.goto("/more");
    const button = page.getByRole("button", { name: language });
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "true");
    for (const path of pages) {
      await page.goto(path);
      await expectUsableLayout(page);
    }
  }

  await page.goto("/more/appearance");
  await page.getByRole("button", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);

  await page.goto("/more/security");
  await page.getByRole("button", { name: "Turn on two-step verification" }).click();
  const secret = await page.getByTestId("totp-secret").innerText();
  const app = new OTPAuth.TOTP({ secret: OTPAuth.Secret.fromBase32(secret) });
  // The previous code stays valid only until the next 30-second step.
  const left = 30_000 - (Date.now() % 30_000);
  if (left < 5_000) await page.waitForTimeout(left + 200);
  await page.getByLabel("6-digit code").fill(app.generate({ timestamp: Date.now() - 30_000 }));
  await page.getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByText("Two-step verification is on")).toBeVisible();

  await page.goto("/more");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/sign-in/);

  await signIn(page, email);
  await expect(page).toHaveURL(/\/verify-2fa/);
  await page.goto("/today");
  await expect(page).toHaveURL(/\/verify-2fa/);
  await page.getByLabel(/authenticator app/).fill(app.generate());
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page).toHaveURL(/\/today/);
});

test("signed-out visitors are sent to sign in", async ({ page }) => {
  for (const path of ["/today", "/more/security", "/welcome", "/verify-2fa"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/sign-in/);
  }
});
