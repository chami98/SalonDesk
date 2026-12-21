import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { createSalonInGuide, expectUsableLayout, signIn } from "./helpers";

const heading = (page: Page, name: string | RegExp) => page.getByRole("heading", { level: 1, name });

async function check(page: Page) {
  await expectUsableLayout(page);
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

test("a new owner is guided, can leave and come back, and gets one tour", async ({ page, browser }) => {
  test.setTimeout(180_000);
  const email = `${randomUUID()}@example.com`;
  const salon = `Guide ${randomUUID().slice(0, 8)}`;
  await signIn(page, email);
  await expect(page).toHaveURL(/\/welcome/);
  await expect(heading(page, "Welcome to SalonDesk")).toBeVisible();
  await page.waitForTimeout(400); // the step eases in
  await check(page);

  // The dashboard cannot be opened directly.
  await page.goto("/today");
  await expect(page).toHaveURL(/\/welcome/);

  await page.getByRole("button", { name: "Get Started" }).click();
  await expect(heading(page, "About you")).toBeFocused();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Enter your name", { exact: true })).toBeVisible();

  // A failed request says so and keeps what was typed.
  await page.getByLabel("Your name").fill("Nimali");
  await page.route("**/welcome", (route) => (route.request().method() === "POST" ? route.abort() : route.continue()));
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Check your connection")).toBeVisible();
  await expect(page.getByLabel("Your name")).toHaveValue("Nimali");
  await page.unroute("**/welcome");

  // Keyboard alone moves on.
  await page.getByLabel("Your name").press("Enter");
  await expect(heading(page, "Your salon")).toBeVisible();
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.getByLabel("Your name")).toHaveValue("Nimali");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Salon name").fill(salon);
  await page.getByLabel("Branch name or town").fill("Kandy");
  await page.getByLabel("Salon phone (optional)").fill("12");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Enter a Sri Lankan phone number")).toBeVisible();
  await page.getByLabel("Salon phone (optional)").fill("081 222 3333");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(heading(page, "Opening hours")).toBeVisible();
  await page.waitForTimeout(400);
  await check(page);

  // Refresh, then another device, both resume here.
  await page.reload();
  await expect(heading(page, "Opening hours")).toBeVisible();
  const other = await (await browser.newContext()).newPage();
  await signIn(other, email);
  await expect(heading(other, "Opening hours")).toBeVisible();
  await other.context().close();

  // So does signing out and back in.
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/sign-in/);
  await signIn(page, email);
  await expect(heading(page, "Opening hours")).toBeVisible();

  await page.getByRole("button", { name: "Continue" }).click();
  await expect(heading(page, "What do you offer?")).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Pick at least one list")).toBeVisible();
  await page.getByLabel("Gents").check();
  await page.waitForTimeout(400);
  await check(page);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(heading(page, "What you can do")).toBeVisible();
  await page.waitForTimeout(400);
  await check(page);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(heading(page, "You are ready")).toBeVisible();
  await expect(page.getByText(/services are ready/)).toBeVisible();
  await page.getByRole("button", { name: "Go to Dashboard" }).click();
  await expect(page).toHaveURL(/\/today/);

  // The tour: next, back, finish.
  const tour = page.getByRole("dialog");
  await expect(tour.getByRole("heading", { name: "Start here" })).toBeVisible();
  await tour.getByRole("button", { name: "Next" }).click();
  await expect(tour.getByRole("heading", { name: "Calendar" })).toBeVisible();
  await tour.getByRole("button", { name: "Back" }).click();
  await expect(tour.getByRole("heading", { name: "Start here" })).toBeVisible();
  while (await tour.getByRole("button", { name: "Next" }).count()) {
    // The card stays on screen at every stop.
    await page.waitForTimeout(250);
    await expect(tour.getByRole("button", { name: "Next" })).toBeInViewport({ ratio: 1 });
    await tour.getByRole("button", { name: "Next" }).click();
  }
  await tour.getByRole("button", { name: "Finish" }).click();
  await expect(tour).toHaveCount(0);

  await page.reload();
  await expect(heading(page, "Today")).toBeVisible();
  await expect(page.getByRole("button", { name: "Walk-in" })).toBeVisible();
  await expect(tour).toHaveCount(0);
  await page.goto("/welcome");
  await expect(page).toHaveURL(/\/today/);

  // Asked for again from More, and Escape closes it.
  await page.goto("/more");
  await page.getByRole("link", { name: "Take the tour" }).click();
  await expect(tour.getByRole("heading", { name: "Start here" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(tour).toHaveCount(0);
  await expect(page).toHaveURL(/\/today$/);
});

test("a returning owner goes straight to the dashboard", async ({ page }) => {
  const email = `${randomUUID()}@example.com`;
  await signIn(page, email);
  await createSalonInGuide(page, `Back ${randomUUID().slice(0, 8)}`);
  for (const h of ["Opening hours", "What do you offer?", "What you can do"]) {
    await expect(heading(page, h)).toBeVisible();
    await page.getByRole("button", { name: "Skip this step" }).click();
  }
  await page.getByRole("button", { name: "Go to Dashboard" }).click();
  await page.getByRole("button", { name: "Skip tour" }).click();
  await page.context().clearCookies();
  await signIn(page, email);
  await expect(page).toHaveURL(/\/today/);
  await expect(heading(page, "Today")).toBeVisible();
});
