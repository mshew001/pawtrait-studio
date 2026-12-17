import { extractFeatures } from "./model/features";
import { scoreExtraction } from "./model/runtime";
import type { Analysis } from "./model/types";
import type { Fixes } from "./templates";
import { UserFacingError, assertAcceptedFile, validateDecodedSize } from "./safeguards";

const WORKING_EDGE = 1400;

export interface WorkingPhoto {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  analysis: Analysis;
}

export async function fileToBitmap(file: File): Promise<ImageBitmap> {
  await assertAcceptedFile(file);
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    validateDecodedSize(bitmap.width, bitmap.height);
    return bitmap;
  } catch (error) {
    if (error instanceof UserFacingError) throw error;
    throw new UserFacingError("The browser could not decode that file. Export a JPEG and try again.");
  }
}

export async function blobToBitmap(blob: Blob): Promise<ImageBitmap> {
  const bitmap = await createImageBitmap(blob);
  validateDecodedSize(bitmap.width, bitmap.height);
  return bitmap;
}

export function drawWorking(bitmap: ImageBitmap): HTMLCanvasElement {
  const scale = Math.min(1, WORKING_EDGE / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new UserFacingError("This browser could not open a canvas.");
  ctx.drawImage(bitmap, 0, 0, width, height);
  return canvas;
}

export async function analyzeCanvas(canvas: HTMLCanvasElement): Promise<Analysis> {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new UserFacingError("This browser could not read the photo.");
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const extraction = extractFeatures(image.data, canvas.width, canvas.height);
  return scoreExtraction(extraction, image.data, canvas.width, canvas.height);
}

export function applyFixes(source: HTMLCanvasElement, analysis: Analysis, fixes: Fixes): HTMLCanvasElement {
  const crop = fixes.crop && analysis.extraction.crop.useful ? analysis.extraction.crop : null;
  const sx = crop ? crop.x * source.width : 0;
  const sy = crop ? crop.y * source.height : 0;
  const sw = crop ? crop.w * source.width : source.width;
  const sh = crop ? crop.h * source.height : source.height;
  const longEdge = Math.max(sw, sh);
  const scale = Math.min(1, WORKING_EDGE / longEdge);
  const width = Math.max(1, Math.round(sw * scale));
  const height = Math.max(1, Math.round(sh * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return source;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, width, height);
  if (!fixes.exposure && !fixes.contrast && !fixes.color && !fixes.sharpen) return canvas;
  const image = ctx.getImageData(0, 0, width, height);
  const data = image.data;
  if (fixes.exposure) applyExposure(data);
  if (fixes.contrast) applyContrast(data);
  if (fixes.color) applySaturation(data, 1.16);
  if (fixes.sharpen) applyUnsharp(data, width, height, 0.45);
  ctx.putImageData(image, 0, 0);
  return canvas;
}

export function variantCanvas(source: HTMLCanvasElement, kind: "blur" | "dark" | "hot"): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = source.width;
  canvas.height = source.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return source;
  ctx.drawImage(source, 0, 0);
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = image.data;
  if (kind === "dark") {
    for (let i = 0; i < data.length; i += 4) {
      data[i] = data[i] * 0.38;
      data[i + 1] = data[i + 1] * 0.38;
      data[i + 2] = data[i + 2] * 0.38;
    }
  } else if (kind === "hot") {
    for (let i = 0; i < data.length; i += 4) {
      data[i] = Math.min(255, data[i] * 1.55 + 50);
      data[i + 1] = Math.min(255, data[i + 1] * 1.55 + 50);
      data[i + 2] = Math.min(255, data[i + 2] * 1.55 + 50);
    }
  } else {
    boxBlurImage(data, canvas.width, canvas.height, 5);
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

function applyExposure(data: Uint8ClampedArray): void {
  let sum = 0;
  const pixels = data.length / 4;
  for (let i = 0; i < data.length; i += 4) {
    sum += (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
  }
  const mean = Math.min(0.92, Math.max(0.08, sum / pixels));
  const gamma = clamp(Math.log(0.52) / Math.log(mean), 0.45, 1.85);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = Math.pow(data[i] / 255, gamma) * 255;
    data[i + 1] = Math.pow(data[i + 1] / 255, gamma) * 255;
    data[i + 2] = Math.pow(data[i + 2] / 255, gamma) * 255;
  }
}

function applyContrast(data: Uint8ClampedArray): void {
  for (let channel = 0; channel < 3; channel++) {
    const values: number[] = [];
    for (let i = channel; i < data.length; i += 4) values.push(data[i]);
    values.sort((a, b) => a - b);
    const lo = values[Math.floor(values.length * 0.02)] ?? 0;
    const hi = values[Math.floor(values.length * 0.98)] ?? 255;
    const span = Math.max(12, hi - lo);
    for (let i = channel; i < data.length; i += 4) {
      const stretched = ((data[i] - lo) / span) * 255;
      data[i] = data[i] * 0.4 + stretched * 0.6;
    }
  }
}

function applySaturation(data: Uint8ClampedArray, amount: number): void {
  for (let i = 0; i < data.length; i += 4) {
    const gray = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    data[i] = gray + (data[i] - gray) * amount;
    data[i + 1] = gray + (data[i + 1] - gray) * amount;
    data[i + 2] = gray + (data[i + 2] - gray) * amount;
  }
}

function applyUnsharp(data: Uint8ClampedArray, width: number, height: number, amount: number): void {
  const copy = data.slice();
  const blurred = boxBlurImage(copy, width, height, 1);
  for (let i = 0; i < data.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      data[i + c] = data[i + c] + amount * (data[i + c] - blurred[i + c]);
    }
  }
}

function boxBlurImage(data: Uint8ClampedArray, width: number, height: number, radius: number): Uint8ClampedArray {
  const out = data.slice();
  const tmp = new Float64Array(data.length);
  const win = radius * 2 + 1;
  for (let y = 0; y < height; y++) {
    for (let c = 0; c < 3; c++) {
      let sum = 0;
      for (let k = -radius; k <= radius; k++) sum += data[(y * width + clampIndex(k, width)) * 4 + c];
      for (let x = 0; x < width; x++) {
        tmp[(y * width + x) * 4 + c] = sum / win;
        sum -= data[(y * width + clampIndex(x - radius, width)) * 4 + c];
        sum += data[(y * width + clampIndex(x + radius + 1, width)) * 4 + c];
      }
    }
  }
  for (let x = 0; x < width; x++) {
    for (let c = 0; c < 3; c++) {
      let sum = 0;
      for (let k = -radius; k <= radius; k++) sum += tmp[(clampIndex(k, height) * width + x) * 4 + c];
      for (let y = 0; y < height; y++) {
        out[(y * width + x) * 4 + c] = sum / win;
        sum -= tmp[(clampIndex(y - radius, height) * width + x) * 4 + c];
        sum += tmp[(clampIndex(y + radius + 1, height) * width + x) * 4 + c];
      }
    }
  }
  data.set(out);
  return out;
}

function clampIndex(value: number, length: number): number {
  if (value < 0) return 0;
  if (value >= length) return length - 1;
  return value;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
