import { expect, type Page } from "@playwright/test";
import { Client } from "pg";

export async function codeFor(page: Page, recipient: string) {
  const inbox = await page.context().newPage();
  await inbox.goto("/dev/inbox");
  const message = inbox.locator("li").filter({ hasText: recipient }).first();
  const code = /\b\d{6}\b/.exec(await message.innerText())?.[0] ?? "";
  await inbox.close();
  return code;
}

/** Every test signs in from one address; the real per-address limits would stop the suite. */
async function resetLimits() {
  const client = new Client({ connectionString: process.env.MIGRATION_DATABASE_URL });
  await client.connect();
  await client.query('DELETE FROM "RateLimit"; DELETE FROM "Throttle"');
  await client.end();
}

export async function signIn(page: Page, email: string) {
  await resetLimits();
  await page.goto("/sign-in");
  await page.getByLabel("Phone number or email").fill(email);
  await page.getByRole("button", { name: "Send code" }).click();
  await expect(page.getByLabel("6-digit code")).toBeVisible();
  await page.getByLabel("6-digit code").fill(await codeFor(page, email));
  await page.getByRole("button", { name: "Verify" }).click();
}

/** Nothing sticks out sideways, and every button, field and nav link is 48px tall. */
export async function expectUsableLayout(page: Page) {
  await expect(page.locator("h1:visible")).toBeVisible();
  const problems = await page.evaluate(() => {
    const found: string[] = [];
    const extra = document.documentElement.scrollWidth - window.innerWidth;
    if (extra > 0) found.push(`scrolls sideways by ${extra}px`);
    for (const el of document.querySelectorAll<HTMLElement>("main button, main input:not([type=checkbox]):not([type=hidden]), main select, nav a")) {
      const { height } = el.getBoundingClientRect();
      if (height && height < 47.5) found.push(`${el.textContent || el.id} is ${height}px tall`);
    }
    return found;
  });
  expect(problems, page.url()).toEqual([]);
}

/** Fills the first-run guide up to the point where the salon exists. */
export async function createSalonInGuide(page: Page, salonName: string) {
  await page.getByRole("button", { name: "Get Started" }).click();
  await page.getByLabel("Your name").fill("Nimali");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Salon name").fill(salonName);
  await page.getByLabel("Branch name or town").fill("Kandy");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Opening hours" })).toBeVisible();
}

/** Skips the optional steps and the tour, ending on Today. */
export async function finishGuide(page: Page) {
  for (const heading of ["Opening hours", "What do you offer?", "What you can do"]) {
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    await page.getByRole("button", { name: "Skip this step" }).click();
  }
  await page.getByRole("button", { name: "Go to Dashboard" }).click();
  await expect(page).toHaveURL(/\/today/);
  await page.getByRole("button", { name: "Skip tour" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

/** Signs up a fresh salon with the gents service list. */
export async function newSalon(page: Page) {
  const id = Math.random().toString(36).slice(2, 10);
  await signIn(page, `${id}@example.com`);
  await createSalonInGuide(page, `E2E ${id}`);
  await finishGuide(page);
  await page.goto("/more/services");
  await page.getByRole("button", { name: "Gents", exact: true }).click();
  await expect(page.getByText("Gents haircut")).toBeVisible();
  return `E2E ${id}`;
}
