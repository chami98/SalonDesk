import { expect, type Page } from "@playwright/test";

async function codeFor(page: Page, recipient: string) {
  const inbox = await page.context().newPage();
  await inbox.goto("/dev/inbox");
  const message = inbox.locator("li").filter({ hasText: recipient }).first();
  const code = /\b\d{6}\b/.exec(await message.innerText())?.[0] ?? "";
  await inbox.close();
  return code;
}

export async function signIn(page: Page, email: string) {
  await page.goto("/sign-in");
  await page.getByLabel("Phone number or email").fill(email);
  await page.getByRole("button", { name: "Send code" }).click();
  await expect(page.getByLabel("6-digit code")).toBeVisible();
  await page.getByLabel("6-digit code").fill(await codeFor(page, email));
  await page.getByRole("button", { name: "Verify" }).click();
}

/** Nothing sticks out sideways, and every button, field and nav link is 48px tall. */
export async function expectUsableLayout(page: Page) {
  await expect(page.locator("h1")).toBeVisible();
  const problems = await page.evaluate(() => {
    const found: string[] = [];
    const extra = document.documentElement.scrollWidth - window.innerWidth;
    if (extra > 0) found.push(`scrolls sideways by ${extra}px`);
    for (const el of document.querySelectorAll<HTMLElement>("main button, main input:not([type=checkbox]):not([type=hidden]), main select, nav a")) {
      const { height } = el.getBoundingClientRect();
      if (height && height < 47.5) found.push(`${el.textContent || el.id} is ${height}px tall`);
    }
    return found;
  });
  expect(problems, page.url()).toEqual([]);
}
