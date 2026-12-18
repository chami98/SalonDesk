import { expect, test } from "@playwright/test";
import { expectUsableLayout, newSalon } from "./helpers";

test("connects an SMS account and sends an offer to consenting customers", async ({ page }) => {
  await newSalon(page);
  await page.goto("/customers");
  await page.getByRole("button", { name: "Add customer" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Name").fill("Kamala");
  await sheet.getByLabel("Phone number").fill("0712345670");
  await sheet.getByRole("checkbox").check();
  await sheet.getByRole("button", { name: "Save" }).click();
  await expect(page.getByTestId("sync-status")).toContainText("Saved");

  await page.goto("/more/messaging");
  await page.locator("summary:visible", { hasText: "Connect your own" }).click();
  await page.getByRole("textbox", { name: "Sender ID" }).fill("Araliya");
  await page.locator("input[name=apiKey]:visible").fill("test-key");
  await page.getByRole("textbox", { name: "Send the test to" }).fill("0771234567");
  await page.getByRole("button", { name: "Send test and connect" }).click();
  await expect(page.getByText("Connected: Text.lk, sender Araliya")).toBeVisible();
  await expectUsableLayout(page);

  await page.goto("/marketing");
  await page.getByRole("textbox", { name: "Message" }).fill("Hello {name}, 10% off this week");
  await page.getByRole("button", { name: "Preview and cost" }).click();
  await expect(page.getByTestId("sample")).toContainText("Hello Kamala");
  await expectUsableLayout(page);
  const link = (await page.getByTestId("sample").innerText()).match(/\/u\/\S+/)![0];
  await page.getByRole("button", { name: "Send to 1" }).click();
  await expect(page.getByText("Queued.")).toBeVisible();

  await page.goto(link);
  await page.getByRole("button", { name: "Stop offers" }).click();
  await expect(page.getByRole("status")).toContainText("Done");
});
