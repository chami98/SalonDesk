import { expect, test } from "@playwright/test";
import { expectUsableLayout, newSalon } from "./helpers";

test("shows takings and exports reports", async ({ page }) => {
  await newSalon(page);
  await page.goto("/bill");
  await page.getByRole("button", { name: /Gents haircut/ }).click();
  await page.getByRole("button", { name: "Cash" }).click();
  await expect(page.getByTestId("sync-status")).toContainText("Saved");

  await page.goto("/today");
  await expect(page.getByTestId("takings")).toHaveText("Rs 800");
  await page.goto("/reports");
  await expect(page.getByRole("main").getByTestId("report-sales")).toContainText("Rs 800");
  await expectUsableLayout(page);

  const csv = await page.request.get("/api/reports/csv?range=today");
  expect(await csv.text()).toContain('"Net received","800.00"');
  const pdf = await page.request.get("/api/reports/pdf?range=today");
  expect(pdf.status()).toBe(200);
  expect((await pdf.body()).subarray(0, 4).toString()).toBe("%PDF");

  await page.goto("/more/audit");
  await expect(page.getByText("Bill made").filter({ visible: true })).toBeVisible();
  await expectUsableLayout(page);
});
