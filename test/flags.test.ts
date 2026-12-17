import { describe, expect, it } from "vitest";
import { buildFlagTips } from "../src/model/narratives";
import { APPEAL_CAVEAT, appealBand } from "../src/model/score";

function flags(overrides: Record<number, number> = {}): number[] {
  const values = Array.from({ length: 12 }, () => 0.2);
  for (const [index, value] of Object.entries(overrides)) values[Number(index)] = value;
  return values;
}

describe("appeal flags", () => {
  it("turns the stronger flags into at most three tips", () => {
    const tips = buildFlagTips(flags({ 11: 0.9, 3: 0.1, 1: 0.1, 8: 0.95 }));
    expect(tips).toHaveLength(3);
    expect(tips[0]).toMatch(/Blur/);
    expect(tips[1]).toMatch(/Near/);
    expect(tips[2]).toMatch(/Eyes/);
    expect(tips.join(" ")).not.toMatch(/Human/);
  });

  it("stays quiet when no strong flag stands out", () => {
    expect(buildFlagTips(flags({ 1: 0.8, 2: 0.8, 3: 0.8 }))).toEqual([]);
    expect(buildFlagTips([])).toEqual([]);
  });

  it("describes the score as a relative guide with the reported fit", () => {
    expect(appealBand(55).label).toBe("Higher than a typical listing photo");
    expect(appealBand(38).label).toBe("Near a typical listing photo");
    expect(appealBand(28).label).toBe("Below a typical listing photo");
    expect(appealBand(12).label).toBe("Well below a typical listing photo");
    expect(APPEAL_CAVEAT).toMatch(/9,912/);
    expect(APPEAL_CAVEAT).toMatch(/19\.23/);
    expect(APPEAL_CAVEAT).toMatch(/20\.59/);
    expect(APPEAL_CAVEAT).toMatch(/0\.13/);
    expect(APPEAL_CAVEAT.toLowerCase()).not.toMatch(/not yet trained/);
  });
});
