import { expect, test } from "@playwright/test";
import { expectUsableLayout, newSalon } from "./helpers";

test("visitors see the landing page and can go to sign in", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your salon day, organised");
  await expectUsableLayout(page);
  await page.getByRole("link", { name: "Get started free" }).first().click();
  await expect(page).toHaveURL(/\/sign-in/);
});

test("signed-in users skip the landing page", async ({ page }) => {
  await newSalon(page);
  await page.goto("/");
  await expect(page).toHaveURL(/\/today/);
});
