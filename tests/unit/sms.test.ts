import { describe, expect, it } from "vitest";
import { smsSegments } from "@/lib/sms-segments";

describe("SMS parts", () => {
  it("counts plain text at 160, then 153 per part", () => {
    expect(smsSegments("a".repeat(160))).toEqual({ unicode: false, length: 160, segments: 1 });
    expect(smsSegments("a".repeat(161)).segments).toBe(2);
    expect(smsSegments("a".repeat(307)).segments).toBe(3);
  });
  it("counts bracket characters twice", () => {
    expect(smsSegments("€[").length).toBe(4);
  });
  it("counts Sinhala and Tamil at 70, then 67 per part", () => {
    expect(smsSegments("අ".repeat(70)).segments).toBe(1);
    expect(smsSegments("அ".repeat(71))).toMatchObject({ unicode: true, segments: 2 });
    expect(smsSegments("").segments).toBe(0);
  });
});
