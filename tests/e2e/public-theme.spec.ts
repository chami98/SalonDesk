import { expect, test } from "@playwright/test";
import { expectUsableLayout, newSalon } from "./helpers";

test("the public page takes the theme picked under Appearance", async ({ page, browser }) => {
  await newSalon(page);
  await page.goto("/more/page");
  const publicUrl = await page.goto("/more/appearance").then(async () => {
    await page.getByRole("button", { name: "Black and gold" }).click();
    await expect(page.locator("p[role=status]").filter({ hasText: "public page" }).first()).toBeVisible();
    await page.goto("/today");
    return page.getByRole("link", { name: "Open", exact: true }).getAttribute("href");
  });

  // A customer: a fresh browser that never chose a theme.
  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(publicUrl!);
  await expect(visitor.locator("div.gold").first()).toBeVisible();
  await expectUsableLayout(visitor);
});

test("black and red is the look before anyone chooses", async ({ page }) => {
  await page.goto("/sign-in");
  await expect(page.locator("html")).toHaveClass(/\bbold\b/);
});
