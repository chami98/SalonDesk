import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { expectUsableLayout, signIn } from "./helpers";

test("a new salon is set up, shares its QR code and has a public page", async ({ page }) => {
  await signIn(page, `${randomUUID()}@example.com`);
  await page.getByLabel("Your name").fill("Nimali");
  await page.getByLabel("Salon name").fill(`Setup ${randomUUID().slice(0, 8)}`);
  await page.getByLabel("Branch name or town").fill("Kandy");
  await page.getByRole("button", { name: "Create salon" }).click();

  await expect(page).toHaveURL(/\/setup\/salon/);
  await page.getByLabel("Salon phone").fill("081 222 3333");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved")).toBeVisible();
  await expectUsableLayout(page);

  await page.getByRole("link", { name: "Next" }).click();
  await page.getByLabel("Address").fill("12 Temple Street");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved")).toBeVisible();

  await page.getByRole("link", { name: "Next" }).click();
  await expect(page).toHaveURL(/\/setup\/hours/);
  await expectUsableLayout(page);

  await page.getByRole("link", { name: "Next" }).click();
  await page.getByRole("button", { name: "Gents" }).click();
  await expect(page.getByText("Gents haircut")).toBeVisible();
  await expectUsableLayout(page);

  await page.getByRole("link", { name: "Next" }).click();
  await page.getByText("Add staff member").first().click();
  await page.getByLabel("Name", { exact: true }).fill("Ruwan");
  await page.getByRole("button", { name: "Add staff member" }).click();
  await expect(page.getByRole("link", { name: /Ruwan/ })).toBeVisible();
  await expectUsableLayout(page);

  await page.getByRole("link", { name: "Next" }).click();
  await expect(page.getByRole("img", { name: "QR code for Kandy" })).toBeVisible();
  await expectUsableLayout(page);
  const url = await page.getByText(/^http:\/\/localhost:3100\//).innerText();

  await page.goto(url);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Setup");
  await expect(page.getByText("12 Temple Street")).toBeVisible();

  for (const path of ["/today", "/more", "/more/services", "/more/staff", "/more/branches", "/more/schedule", "/more/security"]) {
    await page.goto(path);
    await expectUsableLayout(page);
  }
  await page.goto("/more/staff");
  await page.getByRole("link", { name: /Ruwan/ }).click();
  await expect(page.getByRole("heading", { name: "Working days" })).toBeVisible();
  await expectUsableLayout(page);
});
