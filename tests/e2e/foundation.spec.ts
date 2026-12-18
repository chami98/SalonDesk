import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import * as OTPAuth from "otpauth";

async function codeFor(page: Page, recipient: string) {
  const inbox = await page.context().newPage();
  await inbox.goto("/dev/inbox");
  const message = inbox.locator("li").filter({ hasText: recipient }).first();
  const code = /\b\d{6}\b/.exec(await message.innerText())?.[0] ?? "";
  await inbox.close();
  return code;
}

async function signIn(page: Page, email: string) {
  await page.goto("/sign-in");
  await page.getByLabel("Phone number or email").fill(email);
  await page.getByRole("button", { name: "Send code" }).click();
  await expect(page.getByLabel("6-digit code")).toBeVisible();
  await page.getByLabel("6-digit code").fill(await codeFor(page, email));
  await page.getByRole("button", { name: "Verify" }).click();
}

/** Nothing sticks out sideways, and every button, field and nav link is 48px tall. */
async function expectUsableLayout(page: Page) {
  await expect(page.locator("h1")).toBeVisible();
  const problems = await page.evaluate(() => {
    const found: string[] = [];
    const extra = document.documentElement.scrollWidth - window.innerWidth;
    if (extra > 0) found.push(`scrolls sideways by ${extra}px`);
    for (const el of document.querySelectorAll<HTMLElement>("main button, main input, nav a")) {
      const { height } = el.getBoundingClientRect();
      if (height && height < 47.5) found.push(`${el.textContent || el.id} is ${height}px tall`);
    }
    return found;
  });
  expect(problems, page.url()).toEqual([]);
}

const pages = ["/today", "/calendar", "/bill", "/customers", "/more", "/more/appearance", "/more/security"];

test("sign up, set up a salon, use every screen in three languages, then add 2FA", async ({ page }) => {
  const email = `${randomUUID()}@example.com`;
  await signIn(page, email);

  await expect(page).toHaveURL(/\/welcome/);
  await page.getByLabel("Your name").fill("Nimali");
  await page.getByLabel("Salon name").fill("Salon Araliya");
  await page.getByLabel("Branch name or town").fill("Kandy");
  await page.getByRole("button", { name: "Create salon" }).click();
  await expect(page).toHaveURL(/\/today/);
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
