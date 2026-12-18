import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";
import type { Table } from "./tables";

const escape = (s: string | number) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** The fonts travel inside the page, so the server needs none installed. */
async function fonts() {
  const faces = await Promise.all(
    [["", "latin"], ["-sinhala", "sinhala"], ["-tamil", "tamil"]].map(async ([family, subset]) => {
      const file = path.join(process.cwd(), "node_modules/@fontsource-variable", `noto-sans${family}`, "files", `noto-sans${family}-${subset}-wght-normal.woff2`);
      return `@font-face{font-family:R;src:url(data:font/woff2;base64,${(await readFile(file)).toString("base64")})}`;
    }),
  );
  // Separate family names, so the browser falls through script by script.
  return faces.map((f, i) => f.replace("font-family:R", `font-family:R${i}`)).join("");
}

export async function reportPdf(heading: string, subheading: string, tables: Table[]): Promise<Uint8Array> {
  const body = tables
    .filter((t) => t.rows.length)
    .map(
      (t) =>
        `<h2>${escape(t.title)}</h2><table><tr>${t.head.map((h) => `<th>${escape(h)}</th>`).join("")}</tr>${t.rows
          .map((r) => `<tr>${r.map((c) => `<td>${escape(c)}</td>`).join("")}</tr>`)
          .join("")}</table>`,
    )
    .join("");
  const html = `<!doctype html><meta charset="utf-8"><style>${await fonts()}
    body{font-family:R0,R1,R2,sans-serif;font-size:11px;color:#111}h1{font-size:18px;margin:0}h2{font-size:13px;margin:16px 0 4px}
    table{width:100%;border-collapse:collapse}th,td{border-bottom:1px solid #ddd;padding:3px 4px;text-align:left}
    th+th,td+td{text-align:right}tr{break-inside:avoid}</style><h1>${escape(heading)}</h1><p>${escape(subheading)}</p>${body}`;
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  try {
    const page = await browser.newPage({ javaScriptEnabled: false });
    // Everything is inline; nothing is allowed to load from outside.
    await page.route("**/*", (route) => route.abort());
    await page.setContent(html);
    return await page.pdf({ format: "A4", margin: { top: "14mm", bottom: "14mm", left: "12mm", right: "12mm" } });
  } finally {
    await browser.close();
  }
}
