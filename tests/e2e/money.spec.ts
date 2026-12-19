import { expect, test } from "@playwright/test";
import { expectUsableLayout, newSalon } from "./helpers";

test("records an expense and shows profit and pay rules", async ({ page }) => {
  await newSalon(page);
  await page.goto("/expenses");
  await page.locator("input[name=amount]:visible").first().fill("2500");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText(/Rent · Rs 2,500/)).toBeVisible();
  await expectUsableLayout(page);
  await page.goto("/money");
  await expect(page.getByRole("main").getByTestId("profit")).toContainText("-Rs 2,500");
  await expectUsableLayout(page);
  await page.getByRole("link", { name: "Commission and pay" }).click();
  await expect(page.getByRole("heading", { name: "EPF and ETF rates" })).toBeVisible();
  await expectUsableLayout(page);
});
