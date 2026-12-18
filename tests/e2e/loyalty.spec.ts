import { expect, test } from "@playwright/test";
import { expectUsableLayout, newSalon } from "./helpers";

test("sells a gift voucher", async ({ page }) => {
  await newSalon(page);
  await page.goto("/loyalty");
  await page.locator("input[name=amount]:visible").first().fill("2000");
  await page.getByRole("button", { name: "Sell" }).click();
  await expect(page.getByText(/Rs 2,000 until/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Sold today" })).toBeVisible();
  await expectUsableLayout(page);
});
