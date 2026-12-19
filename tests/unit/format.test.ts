import { describe, expect, it } from "vitest";
import { formatDate, formatPhone } from "@/lib/format";
import { initials } from "@/ui/avatar";

describe("display formats", () => {
  it("shows a mobile number the local way and leaves others alone", () => {
    expect(formatPhone("+94771234567")).toBe("077 123 4567");
    expect(formatPhone("+442071234567")).toBe("+442071234567");
  });

  it("reads a date string as that day in Colombo", () => {
    expect(formatDate("2026-12-19")).toBe("19 Dec 2026");
    expect(formatDate(new Date("2026-12-18T20:00:00Z"))).toBe("19 Dec 2026");
  });

  it("takes whole letters for initials and skips numbers", () => {
    expect(initials("Nimali Perera")).toBe("NP");
    expect(initials("+94771234567")).toBe("");
    expect(initials("කුමාරි")).toBe("කු");
  });
});
