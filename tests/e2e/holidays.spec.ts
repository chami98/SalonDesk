import { expect, test } from "@playwright/test";
import { expectUsableLayout, newSalon } from "./helpers";

test("adds holidays and closes a day, shown on the calendar", async ({ page }) => {
  await newSalon(page);
  await page.goto("/more/holidays");
  await page.getByRole("button", { name: "Add 2027 holidays" }).click();
  await expect(page.getByText("Vesak Poya").first()).toBeVisible();
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Colombo" }).format(new Date());
  await page.getByRole("textbox", { name: "From" }).or(page.locator("input[name=from]:visible")).first().fill(today);
  await page.locator("input[name=to]:visible").fill(today);
  await page.locator("input[name=reason]:visible").fill("Stocktake");
  await page.getByRole("button", { name: "Close", exact: true }).first().click();
  await expect(page.getByText(/Stocktake/).first()).toBeVisible();
  await expectUsableLayout(page);
  await page.goto("/today");
  await expect(page.getByText("Stocktake · Closed")).toBeVisible();
});
