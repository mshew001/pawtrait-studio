import { describe, expect, it } from "vitest";
import {
  DEMO_CARD_MESSAGE,
  cleanText,
  demoCardOk,
  escapeHtml,
  expiryOk,
  luhnOk,
  parseExpiry,
  safeCampaignId,
  sniffImage,
  tooManyReceipts,
} from "../src/safeguards";

describe("safeguards", () => {
  it("sniffs jpeg, png, and webp, and rejects other bytes", () => {
    expect(sniffImage(Uint8Array.of(0xff, 0xd8, 0xff, 0x00))).toBe("jpeg");
    expect(sniffImage(Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe("png");
    const webp = new Uint8Array(12);
    webp.set([0x52, 0x49, 0x46, 0x46], 0);
    webp.set([0x57, 0x45, 0x42, 0x50], 8);
    expect(sniffImage(webp)).toBe("webp");
    expect(sniffImage(Uint8Array.of(0x47, 0x49, 0x46, 0x38))).toBeNull();
  });

  it("accepts only the published demo card", () => {
    expect(demoCardOk("4242 4242 4242 4242")).toBe(true);
    expect(demoCardOk("4242424242424242")).toBe(true);
    const other = "4000000000000002";
    expect(luhnOk(other)).toBe(true);
    expect(demoCardOk(other)).toBe(false);
    expect(demoCardOk("")).toBe(false);
    expect(demoCardOk("42424242424242421")).toBe(false);
    expect(DEMO_CARD_MESSAGE.toLowerCase()).toContain("demo only");
    expect(DEMO_CARD_MESSAGE.toLowerCase()).toContain("test card");
    expect(DEMO_CARD_MESSAGE.includes(other)).toBe(false);
  });

  it("checks Luhn and a future expiry", () => {
    expect(luhnOk("4242 4242 4242 4242")).toBe(true);
    expect(luhnOk("4242424242424243")).toBe(false);
    expect(luhnOk("1234")).toBe(false);
    expect(expiryOk(12, 2030, new Date("2026-12-16T00:00:00Z"))).toBe(true);
    expect(expiryOk(1, 2026, new Date("2026-12-16T00:00:00Z"))).toBe(false);
    expect(parseExpiry("12 / 30")).toEqual({ month: 12, year: 2030 });
    expect(parseExpiry("nope")).toBeNull();
  });

  it("strips control characters and escapes HTML", () => {
    expect(cleanText("a<b>\u0000c", 10)).toBe("a<b>c");
    expect(cleanText("hello", 3)).toBe("hel");
    expect(escapeHtml(`<img alt="x" src='y'>&`)).toBe("&lt;img alt=&quot;x&quot; src=&#39;y&#39;&gt;&amp;");
  });

  it("limits receipts and campaign ids", () => {
    const now = 1_000_000;
    const recent = Array.from({ length: 8 }, (_, i) => now - i * 1000);
    expect(tooManyReceipts(recent, now)).toBe(true);
    expect(tooManyReceipts(recent.slice(0, 3), now)).toBe(false);
    expect(safeCampaignId("abc-1234")).toBe("abc-1234");
    expect(safeCampaignId("../etc/passwd")).toBeNull();
    expect(safeCampaignId("<script>")).toBeNull();
    expect(safeCampaignId("short")).toBeNull();
  });
});
