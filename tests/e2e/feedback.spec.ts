import { expect, test } from "@playwright/test";
import { expectUsableLayout, newSalon } from "./helpers";

test("turns on follow-up messages", async ({ page }) => {
  await newSalon(page);
  await page.goto("/feedback");
  await expect(page.getByRole("heading", { name: "No ratings yet" })).toBeVisible();
  await page.getByLabel("Ask for a rating after each visit").filter({ visible: true }).check();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.locator("p[role=status]").filter({ hasText: "Saved", visible: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Ask for a rating after each visit").filter({ visible: true })).toBeChecked();
  await expectUsableLayout(page);
});
