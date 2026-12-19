import { expect, test } from "@playwright/test";
import { codeFor, expectUsableLayout, newSalon } from "./helpers";

test("a customer books online in Sinhala-ready steps, then changes and cancels", async ({ page, browser }) => {
  await newSalon(page);
  await page.goto("/more/page");
  // The header badge appears once the page is interactive.
  await expect(page.getByTestId("sync-status")).toContainText("Saved");
  await page.getByRole("textbox", { name: "Short line under the name" }).fill("Sharp cuts in Kandy");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.locator("p[role=status]", { hasText: "Saved" })).toBeVisible();
  await page.goto("/today");
  const url = await page.getByText(/^http:\/\/localhost:\d+\//).innerText();

  const visitor = await (await browser.newContext({ viewport: { width: 360, height: 740 } })).newPage();
  await visitor.goto(url);
  await expect(visitor.getByText("Sharp cuts in Kandy")).toBeVisible();
  await expectUsableLayout(visitor);
  await visitor.getByRole("link", { name: "Book now" }).click();
  await expect(visitor.getByRole("heading", { name: "Choose your language" })).toBeVisible();
  await visitor.getByRole("button", { name: "Next", exact: true }).click();
  await visitor.getByRole("button", { name: /Gents haircut/ }).click();
  await visitor.getByRole("button", { name: /Beard trim/ }).click();
  await expectUsableLayout(visitor);
  await expect(visitor.getByRole("button", { name: "Next", exact: true })).toBeInViewport();
  await visitor.getByRole("button", { name: "Next", exact: true }).click();
  // The phone's Back button goes back one step and keeps the choices.
  await visitor.goBack();
  await expect(visitor.getByRole("button", { name: /Gents haircut/ })).toHaveAttribute("aria-pressed", "true");
  await visitor.goForward();
  await visitor.getByRole("button", { name: "Next", exact: true }).click(); // anyone available
  await visitor.locator("[data-date]").nth(2).click();
  await visitor.getByTestId("slots").getByRole("button", { name: "10:00" }).click();
  await expectUsableLayout(visitor);
  await visitor.getByRole("button", { name: "Next", exact: true }).click();
  const digits = String(Math.floor(Math.random() * 10_000_000)).padStart(7, "0");
  await visitor.getByLabel("Customer name").fill("Online Kamal");
  await visitor.getByLabel("Phone number").fill(`075 ${digits}`);
  await visitor.getByRole("button", { name: "Send code" }).click();
  await expect(visitor.getByLabel("6-digit code")).toBeVisible();
  await visitor.getByLabel("6-digit code").fill(await codeFor(page, `+9475${digits}`));
  await visitor.getByRole("button", { name: "Confirm booking" }).click();

  await expect(visitor.getByRole("heading", { name: "You are booked" })).toBeVisible();
  await expectUsableLayout(visitor);
  const ics = await visitor.request.get(`${visitor.url().split("?")[0]}/ics`);
  expect(await ics.text()).toContain("BEGIN:VEVENT");

  await visitor.getByRole("button", { name: "Change time" }).click();
  await visitor.locator("[data-date]").nth(2).click();
  await visitor.getByTestId("slots").getByRole("button", { name: "14:00" }).click();
  await visitor.getByRole("button", { name: "Confirm booking" }).click();
  await expect(visitor.getByText("· 14:00")).toBeVisible();
  await visitor.getByRole("button", { name: "Cancel booking" }).click();
  await visitor.getByRole("button", { name: "Tap again to confirm" }).click();
  await expect(visitor.getByRole("heading", { name: "Booking cancelled" })).toBeVisible();
  await visitor.close();
});
