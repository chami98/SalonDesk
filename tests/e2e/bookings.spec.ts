import { expect, test } from "@playwright/test";
import { expectUsableLayout, newSalon } from "./helpers";

test("books a walk-in, refuses a double booking, and keeps working offline", async ({ page, context }) => {
  await newSalon(page);
  await page.goto("/calendar");
  const walkIn = async (name: string, time: string) => {
    await page.getByRole("button", { name: "New walk-in" }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByRole("button", { name: "Gents haircut" }).click();
    await sheet.getByLabel("Time").fill(time);
    await sheet.getByLabel("Customer name").fill(name);
    await sheet.getByRole("button", { name: "Save" }).click();
    return sheet;
  };

  await expect(await walkIn("Saman", "10:00")).toBeHidden();
  await expect(page.getByTestId("booking-block").filter({ hasText: "Saman" })).toBeVisible();
  await expectUsableLayout(page);

  const clash = await walkIn("Nimal", "10:15");
  await expect(clash.getByRole("alert")).toContainText("already busy");
  await clash.getByRole("button", { name: "Close" }).click();

  // Status, then reschedule without dragging.
  await page.getByTestId("booking-block").filter({ hasText: "Saman" }).click();
  const detail = page.getByRole("dialog");
  await detail.getByRole("button", { name: "Start service" }).click();
  await expect(detail.getByText("In service")).toBeVisible();
  await detail.locator("summary").click();
  await detail.getByLabel("Time").fill("11:00");
  await detail.getByRole("button", { name: "Change time or stylist" }).last().click();
  await expect(page.getByTestId("booking-block").filter({ hasText: "11:00 Saman" })).toBeVisible();

  await expect(page.getByTestId("sync-status")).toContainText("Saved");
  await context.setOffline(true);
  await expect(await walkIn("Offline Ruwan", "14:00")).toBeHidden();
  await expect(page.getByTestId("booking-block").filter({ hasText: "Offline Ruwan" })).toBeVisible();
  await expect(page.getByTestId("sync-status")).toContainText("1 waiting");
  await context.setOffline(false);
  await expect(page.getByTestId("sync-status")).toContainText("Saved");
  await page.reload();
  await expect(page.getByTestId("booking-block").filter({ hasText: "Offline Ruwan" })).toHaveCount(1);

  await page.goto("/customers");
  await page.getByLabel("Search name or phone").first().waitFor();
  await page.getByRole("textbox", { name: "Search name or phone" }).fill("0775556666");
  await page.getByRole("button", { name: /^Add 077/ }).click();
  await expect(page.getByText("077 555 6666").first()).toBeVisible();
  await expectUsableLayout(page);
});

test("drags a booking to another time with a mouse", async ({ page, isMobile }) => {
  test.skip(isMobile, "mouse drag");
  await newSalon(page);
  await page.goto("/calendar");
  await page.getByRole("button", { name: "New walk-in" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("button", { name: "Gents haircut" }).click();
  await sheet.getByLabel("Time").fill("10:00");
  await sheet.getByRole("button", { name: "Save" }).click();
  await expect(sheet).toBeHidden();
  const block = page.getByTestId("booking-block");
  // The grid opens at the current time, which may not be near ten.
  await block.scrollIntoViewIfNeeded();
  const box = (await block.boundingBox())!;
  await page.mouse.move(box.x + 30, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(box.x + 30, box.y + 10 + 96, { steps: 8 }); // one hour at 1.6px a minute
  await page.mouse.up();
  await expect(block).toContainText("11:00");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(block).toContainText("10:00");
});
