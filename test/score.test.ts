import { describe, expect, it } from "vitest";
import { assertWeightContract, modelWeights, scoreBand, scoreFormula } from "../src/model/score";

describe("scoreFormula", () => {
  it("matches the published weights and order", () => {
    assertWeightContract();
    const weights = modelWeights();
    expect(weights).toEqual([0.22, 0.16, 0.1, 0.08, 0.16, 0.12, 0.1, 0.06]);
  });

  it("renormalizes when a feature is masked", () => {
    const weights = modelWeights();
    const ones = [1, 1, 1, 1, 1, 1, 1, 1];
    const all = [1, 1, 1, 1, 1, 1, 1, 1];
    expect(scoreFormula(ones, all, weights)).toBeCloseTo(100, 5);

    const onlySharp = [1, 0, 0, 0, 0, 0, 0, 0];
    expect(scoreFormula([1, 0, 0, 0, 0, 0, 0, 0], onlySharp, weights)).toBeCloseTo(100, 5);

    const half = [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5];
    expect(scoreFormula(half, all, weights)).toBeCloseTo(50, 5);

    const masked = scoreFormula([1, 0, 0, 0, 0, 0, 0, 0], [1, 1, 0, 0, 0, 0, 0, 0], weights);
    const expected = (100 * (0.22 * 1 + 0.16 * 0)) / (0.22 + 0.16);
    expect(masked).toBeCloseTo(expected, 5);
  });

  it("returns 0 when every feature is dropped", () => {
    expect(scoreFormula([1, 1, 1, 1, 1, 1, 1, 1], [0, 0, 0, 0, 0, 0, 0, 0], modelWeights())).toBe(0);
  });

  it("names score bands", () => {
    expect(scoreBand(82).label).toBe("Ready to share");
    expect(scoreBand(61).label).toBe("Workable");
    expect(scoreBand(40).label).toBe("Needs a fix");
    expect(scoreBand(12).label).toBe("Weak ask");
  });
});
