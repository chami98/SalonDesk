import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import * as OTPAuth from "otpauth";
import { Client } from "pg";
import { expectUsableLayout, newSalon, signIn } from "./helpers";

async function accessible(page: Page) {
  await expect(page.locator("h1:visible")).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`), page.url()).toEqual([]);
}

const SCREENS = [
  "/today", "/calendar", "/bill", "/bills", "/customers", "/more", "/reports", "/marketing", "/cash-up",
  "/more/services", "/more/staff", "/more/billing", "/more/messaging", "/more/subscription", "/more/security", "/privacy",
  "/money", "/money/rules", "/expenses", "/stock", "/loyalty", "/queue", "/feedback", "/more/support", "/events", "/deposits",
  "/more/holidays", "/more/packages", "/more/deposits", "/attention",
];

test("main screens pass automated accessibility checks, light and dark", async ({ page }) => {
  test.setTimeout(180_000);
  await newSalon(page);
  for (const path of SCREENS) {
    await page.goto(path);
    await accessible(page);
    await expectUsableLayout(page);
  }
  await page.goto("/more/appearance");
  await page.getByRole("button", { name: "Dark" }).click();
  for (const path of ["/today", "/bill", "/reports"]) {
    await page.goto(path);
    await accessible(page);
  }
});

test("a salon pays by bank slip and the platform admin approves", async ({ page, browser }, info) => {
  // One admin account, so this runs on one screen size.
  test.skip(info.project.name !== "desktop", "single admin account");
  const salon = await newSalon(page);
  await page.goto("/more/subscription");
  await page.locator("input[name=slip]:visible").setInputFiles({
    name: "slip.png",
    mimeType: "image/png",
    buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"),
  });
  await page.getByRole("button", { name: "Send slip" }).click();
  await expect(page.getByText("Slip received")).toBeVisible();

  // A fresh admin each run: an earlier one already has its second step set up.
  const client = new Client({ connectionString: process.env.MIGRATION_DATABASE_URL });
  await client.connect();
  await client.query(`DELETE FROM "User" WHERE email = 'admin@example.com'`);
  await client.end();
  const admin = await (await browser.newContext()).newPage();
  await signIn(admin, "admin@example.com");
  // Platform staff with no salon skip "Set up your salon".
  await admin.waitForURL(/\/admin\/secure/);
  await admin.getByRole("button", { name: "Turn on two-step verification" }).click();
  const secret = await admin.getByTestId("totp-secret").innerText();
  await admin.getByLabel("6-digit code").fill(new OTPAuth.TOTP({ secret: OTPAuth.Secret.fromBase32(secret) }).generate());
  await admin.getByRole("button", { name: "Confirm" }).click();
  await expect(admin.getByText("Two-step verification is on")).toBeVisible();
  for (const path of ["/admin", "/admin/salons", "/admin/plans", "/admin/support", "/admin/payments"]) {
    await admin.goto(path);
    await accessible(admin);
    await expectUsableLayout(admin);
  }
  await admin.goto(`/admin/salons?q=${encodeURIComponent(salon)}`);
  await admin.getByRole("link", { name: salon }).click();
  await expect(admin.getByRole("heading", { level: 1, name: salon })).toBeVisible();
  await accessible(admin);
  await admin.goto("/admin/payments");
  const row = admin.locator("li").filter({ hasText: salon }).filter({ has: admin.getByRole("button", { name: /Approve|approve/ }) });
  await row.getByRole("button", { name: "Approve" }).click();
  await row.getByRole("button", { name: "Tap again to approve" }).click();
  await expect(row).toHaveCount(0);

  await page.reload();
  await expect(page.getByText(/plan, paid until/).filter({ visible: true })).toBeVisible();

  // The owner asks to be deleted; the admin does it and lands back on the list.
  await page.getByLabel("Type the salon's name to confirm").filter({ visible: true }).fill(salon);
  await page.getByRole("button", { name: "Ask us to delete this salon" }).filter({ visible: true }).click();
  await expect(page.getByText(/Deletion asked on/).filter({ visible: true })).toBeVisible();
  await admin.goto("/admin/salons?show=deletion");
  await admin.getByRole("link", { name: salon }).click();
  await admin.getByRole("button", { name: "Delete salon" }).click();
  await admin.getByRole("button", { name: "Tap again. This cannot be undone." }).click();
  await expect(admin).toHaveURL(/\/admin\/salons$/);
  await admin.goto(`/admin/salons?q=${encodeURIComponent(salon)}`);
  await expect(admin.getByText("No salons match")).toBeVisible();
});
