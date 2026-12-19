import { expect, test } from "@playwright/test";
import { expectUsableLayout, newSalon } from "./helpers";

// A 1x1 transparent PNG.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");

test("shows the salon's uploaded logo in the app", async ({ page }) => {
  await newSalon(page);
  await page.goto("/more/page");
  await page.getByLabel("Logo", { exact: true }).first().setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByRole("button", { name: /remove logo/i })).toBeVisible();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator("p[role=status]").filter({ hasText: "Saved" }).first()).toBeVisible();
  await page.goto("/today");
  const logo = page.locator('img[src^="/media/"]:visible');
  await expect(logo).toHaveCount(1);
  // A see-through logo stays a PNG, and it really loads.
  const res = await page.request.get((await logo.getAttribute("src"))!);
  expect(res.headers()["content-type"]).toBe("image/png");
  await expectUsableLayout(page);
});
