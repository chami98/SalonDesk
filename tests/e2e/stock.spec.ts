import { expect, test } from "@playwright/test";
import { expectUsableLayout, newSalon } from "./helpers";

test("adds a product and receives stock", async ({ page }) => {
  await newSalon(page);
  await page.goto("/stock");
  await page.locator("summary:visible", { hasText: "Add a product" }).click();
  await page.locator("input[name=name]:visible").first().fill("Hair gel");
  await page.locator("input[name=price]:visible").first().fill("650");
  await page.getByRole("button", { name: "Add", exact: true }).first().click();
  await expect(page.locator("summary:visible", { hasText: "Hair gel" })).toBeVisible();
  await page.locator("input[name=qty]:visible").first().fill("12");
  await page.getByRole("button", { name: "Save" }).first().click();
  await expect(page.locator("summary:visible", { hasText: "12 item" })).toBeVisible();
  await expectUsableLayout(page);
});
