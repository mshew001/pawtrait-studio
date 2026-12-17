import { describe, expect, it } from "vitest";
import { extractFeatures, featureIndex } from "../src/model/features";
import { analyzeWithFormula } from "../src/model/narratives";

function image(width: number, height: number, fill: [number, number, number]): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = fill[0];
    data[i * 4 + 1] = fill[1];
    data[i * 4 + 2] = fill[2];
    data[i * 4 + 3] = 255;
  }
  return data;
}

function fillRect(
  data: Uint8ClampedArray,
  width: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  rgb: [number, number, number],
): void {
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * width + x) * 4;
      data[i] = rgb[0];
      data[i + 1] = rgb[1];
      data[i + 2] = rgb[2];
      data[i + 3] = 255;
    }
  }
}

function boxBlur(data: Uint8ClampedArray, width: number, height: number, radius: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(data.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let n = 0;
      for (let yy = Math.max(0, y - radius); yy <= Math.min(height - 1, y + radius); yy++) {
        for (let xx = Math.max(0, x - radius); xx <= Math.min(width - 1, x + radius); xx++) {
          const i = (yy * width + xx) * 4;
          r += data[i];
          g += data[i + 1];
          b += data[i + 2];
          n++;
        }
      }
      const o = (y * width + x) * 4;
      out[o] = r / n;
      out[o + 1] = g / n;
      out[o + 2] = b / n;
      out[o + 3] = 255;
    }
  }
  return out;
}

function portrait(offsetX: number): Uint8ClampedArray {
  const data = image(160, 160, [226, 220, 210]);
  fillRect(data, 160, 40 + offsetX, 28, 118 + offsetX, 132, [186, 122, 74]);
  fillRect(data, 160, 62 + offsetX, 58, 70 + offsetX, 66, [12, 12, 12]);
  fillRect(data, 160, 92 + offsetX, 58, 100 + offsetX, 66, [12, 12, 12]);
  return data;
}

describe("extractFeatures", () => {
  it("scores a flat mid-gray frame as soft and low contrast", () => {
    const data = image(160, 160, [128, 128, 128]);
    const extracted = extractFeatures(data, 160, 160);
    expect(extracted.values[featureIndex("sharpness")]).toBeLessThan(0.2);
    expect(extracted.values[featureIndex("contrast")]).toBeLessThan(0.25);
    expect(extracted.values[featureIndex("exposure")]).toBeGreaterThan(0.7);
    expect(extracted.subject.found).toBe(false);
    expect(extracted.mask[featureIndex("eyes")]).toBe(0);
  });

  it("finds a centered subject and a pair of eyes", () => {
    const extracted = extractFeatures(portrait(0), 160, 160);
    expect(extracted.subject.found).toBe(true);
    expect(extracted.subject.cx).toBeGreaterThan(0.4);
    expect(extracted.subject.cx).toBeLessThan(0.6);
    expect(extracted.raw.eyeMode).toBe("pair");
    expect(extracted.mask[featureIndex("eyes")]).toBe(1);
    expect(extracted.values[featureIndex("eyes")]).toBeGreaterThan(0.7);
    expect(extracted.crop.x).toBeGreaterThanOrEqual(0);
    expect(extracted.crop.y).toBeGreaterThanOrEqual(0);
    expect(extracted.crop.x + extracted.crop.w).toBeLessThanOrEqual(1.001);
    expect(extracted.crop.y + extracted.crop.h).toBeLessThanOrEqual(1.001);
  });

  it("rates a centered subject higher than the same subject shoved to the corner", () => {
    const center = extractFeatures(portrait(0), 160, 160);
    const data = image(160, 160, [226, 220, 210]);
    fillRect(data, 160, 4, 8, 70, 90, [186, 122, 74]);
    fillRect(data, 160, 18, 28, 26, 36, [12, 12, 12]);
    fillRect(data, 160, 40, 28, 48, 36, [12, 12, 12]);
    const corner = extractFeatures(data, 160, 160);
    expect(corner.subject.found).toBe(true);
    expect(center.values[featureIndex("centering")]).toBeGreaterThan(
      corner.values[featureIndex("centering")] + 0.2,
    );
  });

  it("drops sharpness after a blur and exposure after a darken", () => {
    const sharp = extractFeatures(portrait(0), 160, 160);
    const blurred = extractFeatures(boxBlur(portrait(0), 160, 160, 4), 160, 160);
    expect(blurred.values[featureIndex("sharpness")]).toBeLessThan(sharp.values[featureIndex("sharpness")] - 0.15);

    const dark = portrait(0);
    for (let i = 0; i < dark.length; i += 4) {
      dark[i] = Math.round(dark[i] * 0.28);
      dark[i + 1] = Math.round(dark[i + 1] * 0.28);
      dark[i + 2] = Math.round(dark[i + 2] * 0.28);
    }
    const dim = extractFeatures(dark, 160, 160);
    expect(dim.raw.meanLuma).toBeLessThan(sharp.raw.meanLuma - 0.15);
    expect(dim.values[featureIndex("exposure")]).toBeLessThan(sharp.values[featureIndex("exposure")] - 0.05);
  });

  it("keeps the appeal score inside 0 to 100", () => {
    const analysis = analyzeWithFormula(extractFeatures(portrait(0), 160, 160));
    expect(analysis.score).toBeGreaterThan(0);
    expect(analysis.score).toBeLessThanOrEqual(100);
    expect(analysis.suggestions.length).toBeGreaterThan(0);
    expect(analysis.narrative.length).toBeGreaterThan(10);
  });
});
