import { expect, test } from "@playwright/test";
import { codeFor, expectUsableLayout, newSalon } from "./helpers";

test("a customer pays a deposit by bank slip and the salon confirms it", async ({ page, browser }) => {
  const salon = await newSalon(page);
  await page.goto("/more/deposits");
  await page.getByRole("textbox", { name: "Bank account details" }).fill("Test Bank, 001-002");
  await page.getByRole("spinbutton", { name: /missed bookings/ }).fill("1");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved").last()).toBeVisible();
  await expectUsableLayout(page);
  await page.goto("/more/services");
  await page.getByRole("link", { name: /Gents haircut/ }).click();
  await page.locator("input[name=deposit]:visible").fill("300");
  await page.getByRole("button", { name: "Save" }).first().click();
  await expect(page.getByRole("status").filter({ hasText: "Saved" }).last()).toBeVisible();

  const slug = salon.toLowerCase().replace(" ", "-");
  const guest = await (await browser.newContext()).newPage();
  await guest.goto(`/${slug}/book`);
  await guest.getByRole("button", { name: "Next", exact: true }).click();
  await guest.getByRole("button", { name: /Gents haircut/ }).click();
  await guest.getByRole("button", { name: "Next", exact: true }).click();
  await guest.getByRole("button", { name: "Next", exact: true }).click();
  await guest.locator("[data-date]").nth(2).click();
  await guest.getByTestId("slots").getByRole("button").first().click();
  await guest.getByRole("button", { name: "Next", exact: true }).click();
  const phone = `075${Date.now().toString().slice(-7)}`;
  await guest.getByLabel("Customer name").fill("Sahan");
  await guest.getByLabel("Phone number").fill(phone);
  await guest.getByRole("button", { name: "Send code" }).click();
  await expect(guest.getByLabel("6-digit code")).toBeVisible();
  await guest.getByLabel("6-digit code").fill(await codeFor(page, `+94${phone.slice(1)}`));
  await guest.getByRole("button", { name: "Confirm booking" }).click();
  await expect(guest.getByText("Pay a deposit of Rs 300")).toBeVisible();
  await guest.locator("#deposit-slip").setInputFiles({
    name: "slip.png", mimeType: "image/png",
    buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"),
  });
  await expect(guest.getByText("We have your slip")).toBeVisible();
  await expectUsableLayout(guest);

  await page.goto("/deposits");
  await page.getByRole("button", { name: "Money received" }).click();
  await page.getByRole("button", { name: "Tap again to confirm" }).click();
  await expect(page.getByText("Paid", { exact: true })).toBeVisible();
  await expectUsableLayout(page);
});
