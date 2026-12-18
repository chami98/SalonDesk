import { expect, test } from "@playwright/test";
import { expectUsableLayout, newSalon } from "./helpers";

test("sends a support request", async ({ page }) => {
  await newSalon(page);
  await page.goto("/more/support");
  await page.locator("input[name=subject]:visible").fill("Printer help");
  await page.locator("textarea[name=body]:visible").fill("It will not connect");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Printer help" }).filter({ visible: true })).toContainText("Open");
  await expectUsableLayout(page);
});
