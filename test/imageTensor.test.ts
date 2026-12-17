import { describe, expect, it } from "vitest";
import { toNCHW224 } from "../src/model/imageTensor";

describe("toNCHW224", () => {
  it("normalizes a flat gray image with ImageNet statistics", () => {
    const data = new Uint8ClampedArray(8 * 8 * 4);
    for (let i = 0; i < 64; i++) {
      data[i * 4] = 128;
      data[i * 4 + 1] = 128;
      data[i * 4 + 2] = 128;
      data[i * 4 + 3] = 255;
    }
    const tensor = toNCHW224(data, 8, 8);
    expect(tensor).toHaveLength(3 * 224 * 224);
    const expected = (128 / 255 - 0.485) / 0.229;
    expect(tensor[0]).toBeCloseTo(expected, 4);
    expect(tensor[224 * 224]).toBeCloseTo((128 / 255 - 0.456) / 0.224, 4);
  });
});
