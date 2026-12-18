import { expect, test } from "@playwright/test";
import { expectUsableLayout, newSalon } from "./helpers";

test("adds a walk-in, calls them, and shows the TV board", async ({ page }) => {
  await newSalon(page);
  await page.goto("/queue");
  await page.locator("input[name=name]:visible").first().fill("Kamal Perera");
  await page.getByRole("button", { name: "Add to queue" }).click();
  await page.getByRole("button", { name: "Call", exact: true }).click();
  await expect(page.getByText("Now serving")).toBeVisible();
  await expectUsableLayout(page);
  const href = await page.getByRole("link", { name: "Open TV display" }).getAttribute("href");
  await page.goto(href!);
  await expect(page.getByText("#1 Kamal")).toBeVisible();
  await expect(page.getByText("Perera")).toHaveCount(0);
  await expectUsableLayout(page);
});
