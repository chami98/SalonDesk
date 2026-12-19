import { expect, test } from "@playwright/test";
import { expectUsableLayout, newSalon } from "./helpers";

test("bills while offline, survives a reload, and syncs exactly once", async ({ page, context }) => {
  await newSalon(page);
  await page.goto("/today");
  // Wait until the screens are stored for offline use.
  await page.waitForFunction(async () => Boolean(await caches.match("/bill", { ignoreVary: true })), undefined, { timeout: 60_000 });

  await page.goto("/bill");
  await expect(page.getByRole("button", { name: /Gents haircut/ })).toBeVisible();
  await context.setOffline(true);
  await page.getByRole("button", { name: /Gents haircut/ }).click();
  await expect(page.getByTestId("total")).toHaveText("Rs 800");
  await page.getByRole("button", { name: "Cash" }).click();
  await expect(page.getByRole("heading", { name: "Bill saved" })).toBeVisible();
  await expect(page.getByTestId("receipt")).toContainText("KAN-A-00001");
  await expect(page.getByTestId("sync-status")).toContainText("1 waiting");
  await expectUsableLayout(page);

  // The power goes: the screen is reopened with no network.
  await page.reload();
  await expect(page.getByRole("button", { name: /Gents haircut/ })).toBeVisible();
  await expect(page.getByTestId("sync-status")).toContainText("1 waiting");
  await page.getByRole("button", { name: /Beard trim/ }).click();
  await page.getByRole("button", { name: "Cash" }).click();
  await expect(page.getByTestId("receipt")).toContainText("KAN-A-00002");

  await context.setOffline(false);
  await expect(page.getByTestId("sync-status")).toContainText("Saved", { timeout: 30_000 });
  await page.goto("/bills");
  await expect(page.getByRole("button", { name: /KAN-A-0000/ })).toHaveCount(2);
  await expectUsableLayout(page);
});

test("splits a payment, leaves credit, collects it and voids", async ({ page }) => {
  await newSalon(page);
  await page.goto("/bill");
  await page.getByRole("button", { name: /Gents haircut/ }).click();
  await page.getByRole("button", { name: "More options" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Phone number").fill("0772221111");
  await sheet.getByLabel("Discount").fill("100");
  await sheet.getByLabel("Card").fill("300");
  await sheet.getByLabel("Cash").fill("200");
  await sheet.getByRole("button", { name: "Save bill" }).click();
  await expect(page.getByTestId("receipt")).toContainText("Balance due");

  await page.goto("/bills");
  await page.getByRole("button", { name: "Unpaid" }).click();
  await page.getByRole("button", { name: /KAN-A|Part paid/ }).first().click();
  const detail = page.getByRole("dialog");
  await detail.getByRole("button", { name: "Record payment" }).click();
  await expect(detail.getByText("Balance due")).toHaveCount(0);
  await detail.getByRole("button", { name: "Void bill" }).click();
  await detail.getByLabel("Reason").fill("Test entry");
  await detail.getByRole("button", { name: "Void bill" }).last().click();
  await expect(detail.getByRole("status").filter({ hasText: /^Voided$/ })).toBeVisible();

  await page.goto("/cash-up");
  await page.getByRole("textbox", { name: "Cash counted now (Rs)" }).fill("0");
  await page.getByRole("button", { name: "Close the day" }).click();
  await expect(page.getByText("Balanced")).toBeVisible();
  await expectUsableLayout(page);
  await page.goto("/more/billing");
  await expectUsableLayout(page);
});
