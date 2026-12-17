import { describe, expect, it } from "vitest";
import { formatUSD, processingFeeCents, projectCosts, splitGift, splitPass } from "../src/money";

describe("money splits", () => {
  it("charges the published card-fee shape and sums back to the amount", () => {
    expect(processingFeeCents(400)).toBe(42);
    expect(processingFeeCents(2500)).toBe(103);
    for (const split of [splitPass(400), splitGift(2500), splitGift(1000)]) {
      expect(split.feeCents + split.rescuerCents + split.petfinderCents + split.opsCents).toBe(split.amountCents);
    }
  });

  it("sends most of a Studio Pass to the rescuer", () => {
    const split = splitPass();
    expect(split.rescuerCents).toBeGreaterThan(split.petfinderCents);
    expect(split.rescuerCents).toBeGreaterThan(split.opsCents);
    expect(split.opsCents).toBeGreaterThan(0);
  });

  it("formats cents", () => {
    expect(formatUSD(400)).toBe("$4.00");
    expect(formatUSD(103)).toBe("$1.03");
    expect(formatUSD(0)).toBe("$0.00");
  });

  it("keeps run cost at zero in the projection", () => {
    const projection = projectCosts({
      users: 1000,
      finishRate: 0.45,
      passRate: 0.12,
      giftRate: 0.08,
      avgGiftCents: 2500,
      includeSponsor: false,
      sponsorCents: 2500,
      sponsorRate: 0.5,
      assetMegabytes: 6,
      cdnDollarsPerGb: 0.08,
    });
    expect(projection.hostingDollars).toBe(0);
    expect(projection.inferenceDollars).toBe(0);
    expect(projection.passCount).toBeCloseTo(54, 5);
    expect(projection.grossCents).toBeGreaterThan(projection.feeCents);
    expect(projection.bandwidthCounterfactualDollars).toBeGreaterThan(0);
    expect(projection.bandwidthCounterfactualDollars).toBeLessThan(2);
  });
});
