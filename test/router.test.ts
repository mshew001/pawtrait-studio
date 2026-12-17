import { describe, expect, it } from "vitest";
import { parseHash } from "../src/router";

describe("parseHash", () => {
  it("routes the studio pages", () => {
    expect(parseHash("")).toEqual({ name: "home" });
    expect(parseHash("#/studio")).toEqual({ name: "studio" });
    expect(parseHash("#/cost")).toEqual({ name: "cost" });
    expect(parseHash("#/nope")).toEqual({ name: "missing" });
  });

  it("keeps checkout and campaign ids inside a safe shape", () => {
    expect(parseHash("#/checkout?kind=gift&amount=25&campaign=abc-12345678")).toEqual({
      name: "checkout",
      kind: "gift",
      amountDollars: 25,
      campaignId: "abc-12345678",
    });
    expect(parseHash("#/checkout?kind=gift&amount=1&campaign=../x")).toMatchObject({
      name: "checkout",
      kind: "gift",
      amountDollars: undefined,
      campaignId: undefined,
    });
    expect(parseHash("#/c/abc-12345678")).toEqual({ name: "campaign", id: "abc-12345678" });
    expect(parseHash("#/c/abc%2D12345678")).toEqual({ name: "campaign", id: "abc-12345678" });
    expect(parseHash("#/c/<bad>")).toEqual({ name: "missing", subject: "campaign" });
  });

  it("treats a broken campaign encoding as not found", () => {
    expect(parseHash("#/c/%")).toEqual({ name: "missing", subject: "campaign" });
    expect(parseHash("#/c/%E0%A4%A")).toEqual({ name: "missing", subject: "campaign" });
    expect(parseHash("#/c/%ZZ")).toEqual({ name: "missing", subject: "campaign" });
    expect(() => parseHash("#/c/%")).not.toThrow();
  });
});
