import { expect, test } from "@playwright/test";
import { expectUsableLayout, newSalon } from "./helpers";

test("prepares a wedding quotation and confirms it", async ({ page }) => {
  await newSalon(page);
  await page.goto("/events");
  const date = new Date(Date.now() + 40 * 86_400_000).toISOString().slice(0, 10);
  await page.locator("input[name=date]:visible").fill(date);
  await page.locator("input[name=name]:visible").fill("Ishara");
  await page.locator("input[name=phone]:visible").fill("0770005555");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page).toHaveURL(/\/events\/[0-9a-f-]{36}/);

  await page.locator("input[name=person]:visible").fill("Bride");
  await page.locator("input[name=description]:visible").fill("Bridal dressing");
  await page.locator("input[name=price]:visible").fill("45000");
  await page.locator("input[name=time]:visible").fill("06:00");
  await page.getByRole("button", { name: "Add", exact: true }).first().click();
  await expect(page.getByTestId("event-total")).toHaveText("Rs 45,000");
  await page.getByRole("button", { name: "Suggest advance and balance" }).click();
  await expect(page.getByText(/Advance · due/)).toBeVisible();
  await expectUsableLayout(page);
  await page.getByRole("button", { name: "Confirm and hold staff time" }).click();
  await expect(page.getByText("Confirmed", { exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Agreement" }).click();
  await expect(page.getByText("Customer's signature")).toBeVisible();
  await expectUsableLayout(page);
});
