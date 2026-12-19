import { expect, test } from "@playwright/test";
import { expectUsableLayout, newSalon } from "./helpers";

test("saves allergy notes, a formula and a consented photo", async ({ page }) => {
  await newSalon(page);
  await page.goto("/customers");
  await page.locator("input[name=q]:visible").last().fill("0771234567");
  await page.getByRole("button", { name: "Add 077 123 4567" }).click();
  await page.locator("li button:visible").first().click();
  await page.getByRole("link", { name: "History, formulas and photos" }).click();
  await page.locator("main textarea[name=allergies]").fill("PPD dye");
  await page.getByRole("main").getByLabel("Customer agrees to photos being kept").check();
  await page.getByRole("button", { name: "Save" }).first().click();
  await expect(page.getByRole("note")).toContainText("PPD dye");
  await page.locator("main textarea[name=formula]").fill("6N + 20 vol");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "6N + 20 vol" })).toBeVisible();
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  await page.locator("#customer-photo").setInputFiles({ name: "a.png", mimeType: "image/png", buffer: png });
  await expect(page.locator('img[src^="/api/photos/"]')).toBeVisible();
  await expectUsableLayout(page);
});
