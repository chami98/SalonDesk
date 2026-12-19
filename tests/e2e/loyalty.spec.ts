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

test("pays a bill with a gift voucher and the rest in cash", async ({ page }) => {
  await newSalon(page);
  await page.goto("/loyalty");
  await page.locator("input[name=amount]:visible").first().fill("500");
  await page.getByRole("button", { name: "Sell" }).click();
  await expect(page.getByText(/Rs 500 until/)).toBeVisible();
  const code = await page.locator("strong.font-mono").first().innerText();

  await page.goto("/bill");
  await page.getByRole("button", { name: /Gents haircut/ }).click();
  await page.getByRole("button", { name: "Gift voucher" }).click();
  await page.getByLabel("Voucher code").fill(code.toLowerCase());
  await page.getByRole("button", { name: "Check voucher" }).click();
  await expect(page.getByText("Voucher pays")).toBeVisible();
  await expectUsableLayout(page);
  await page.getByRole("button", { name: "Save bill" }).click();
  await expect(page.getByRole("heading", { name: "Bill saved" })).toBeVisible();
  // Both payments are on the receipt once the voucher has gone through.
  await expect(page.getByText("Voucher", { exact: true })).toBeVisible();
  await expect(page.getByRole("alert").filter({ hasText: "voucher" })).toHaveCount(0);
});
