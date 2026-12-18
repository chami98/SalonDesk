import { describe, expect, it } from "vitest";
import { decrypt, encrypt } from "@/lib/crypto";
import { toLkMobile } from "@/lib/phone";
import { can } from "@/domain/permissions";
import { slugify } from "@/domain/salon";
import en from "../../messages/en.json";
import si from "../../messages/si.json";
import ta from "../../messages/ta.json";

describe("phone numbers", () => {
  it.each(["077 123 4567", "0771234567", "+94771234567", "94771234567"])("normalises %s", (v) => {
    expect(toLkMobile(v)).toBe("+94771234567");
  });
  it.each(["0112345678", "+447700900123", "12345", "hello"])("rejects %s", (v) => {
    expect(toLkMobile(v)).toBeNull();
  });
});

describe("secrets", () => {
  it("round-trips and rejects tampering", () => {
    const sealed = encrypt("api-key");
    expect(sealed).not.toContain("api-key");
    expect(decrypt(sealed)).toBe("api-key");
    const [iv, tag, body] = sealed.split(".") as [string, string, string];
    const flipped = Buffer.from(body, "base64");
    flipped[0] = (flipped[0] ?? 0) ^ 1;
    expect(() => decrypt([iv, tag, flipped.toString("base64")].join("."))).toThrow();
  });
});

describe("permissions", () => {
  it("limits what a stylist and receptionist can do", () => {
    expect(can("STYLIST", "bill.create")).toBe(false);
    expect(can("RECEPTIONIST", "bill.create")).toBe(true);
    expect(can("MANAGER", "salon.manage")).toBe(false);
    expect(can("OWNER", "salon.manage")).toBe(true);
  });
});

it("makes a URL slug even from a Sinhala-only name", () => {
  expect(slugify("Salon Araliya!")).toBe("salon-araliya");
  expect(slugify("අරලිය")).toBe("salon");
});

it("has the same message keys in all three languages", () => {
  const keys = (o: object) =>
    Object.entries(o).flatMap(([ns, v]) => Object.keys(v as object).map((k) => `${ns}.${k}`)).sort();
  expect(keys(si)).toEqual(keys(en));
  expect(keys(ta)).toEqual(keys(en));
});
