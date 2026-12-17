import { FEATURE_KEYS, type Confidence, type Extraction, type EyeMode, type RawMeasures } from "./types";

const LONG_EDGE = 160;

/**
 * Classical photo measurements on a long-edge-160 working image.
 * Subject location starts from frequency-tuned saliency (Achanta et al., CVPR 2009)
 * mixed with contrast against the border. A second pass pulls in nearby salient
 * fur, so ears and paws join the body instead of only the brightest patch.
 * It is not a trained detector. Eye contact is a dark-blob heuristic and is
 * left out of the score when it is not confident.
 */
export function extractFeatures(rgba: Uint8ClampedArray, width: number, height: number): Extraction {
  if (width < 8 || height < 8 || rgba.length < width * height * 4) {
    throw new Error("Image is too small to measure.");
  }

  const { outW, outH } = fitLongEdge(width, height, LONG_EDGE);
  const rgb = resizeArea(rgba, width, height, outW, outH);
  const gray = toGray(rgb);
  const count = outW * outH;

  const meanLuma = mean(gray) / 255;
  const clipFraction = clipRate(gray);
  const lumaStd = stdev01(gray, meanLuma);
  const colorfulness = haslerColorfulness(rgb);

  const saliency = subjectSaliency(rgb, outW, outH);
  const subjectMask = locateSubject(saliency, outW, outH);
  const subjectStats = maskStats(subjectMask, outW, outH);

  const globalVar = laplacianVariance(gray, outW, outH, null);
  let laplacianVar = globalVar.variance;
  let sharpConfidence: Confidence = "high";
  if (subjectStats && subjectStats.area >= 40) {
    const insideVar = laplacianVariance(gray, outW, outH, subjectMask);
    if (insideVar.count >= 30) {
      laplacianVar = insideVar.variance;
      sharpConfidence = insideVar.count < 80 ? "medium" : "high";
    }
  }
  const sharpValue = sharp01(laplacianVar);
  const usedLaplacian = laplacianVar;

  const exposureValue = exposure01(meanLuma, clipFraction);
  const contrastValue = contrast01(lumaStd);
  const colorValue = clamp01(colorfulness / 58);

  let sizeValue = 0.5;
  let centerValue = 0.5;
  let backgroundValue = 0.5;
  let sizeUsed = false;
  let centerUsed = false;
  let backgroundUsed = false;
  let centerDist = 0;
  let subjectArea = 0;
  let edgeRatio: number | null = null;
  let subject = emptySubject();

  if (subjectMask && subjectStats && subjectStats.area / count >= 0.025) {
    subjectArea = subjectStats.area / count;
    const bboxArea =
      ((subjectStats.maxX - subjectStats.minX + 1) * (subjectStats.maxY - subjectStats.minY + 1)) / count;
    const cx = subjectStats.sumX / subjectStats.area / outW;
    const cy = subjectStats.sumY / subjectStats.area / outH;
    centerDist = Math.hypot(cx - 0.5, cy - 0.5);
    sizeValue = size01(Math.max(subjectArea, bboxArea * 0.85));
    centerValue = clamp01(1 - centerDist / 0.34);
    sizeUsed = true;
    centerUsed = true;
    subject = {
      found: true,
      x: subjectStats.minX / outW,
      y: subjectStats.minY / outH,
      w: (subjectStats.maxX - subjectStats.minX + 1) / outW,
      h: (subjectStats.maxY - subjectStats.minY + 1) / outH,
      cx,
      cy,
    };

    const edges = edgeRatioInside(gray, outW, outH, subjectMask);
    edgeRatio = edges.ratio;
    if (edges.outsideFraction >= 0.12 && edges.insideMean > 0) {
      backgroundValue = clamp01(1 - (edges.ratio - 0.35) / 1.15);
      backgroundUsed = true;
    }
  }

  const eyes = measureEyes(gray, outW, outH, subjectStats, subjectArea);
  const eyeValue = eyes.used ? eyes.value : 0.5;

  const values = [
    sharpValue,
    exposureValue,
    contrastValue,
    colorValue,
    sizeUsed ? sizeValue : 0.5,
    centerUsed ? centerValue : 0.5,
    eyeValue,
    backgroundUsed ? backgroundValue : 0.5,
  ].map(clamp01);

  const mask = [
    1,
    1,
    1,
    1,
    sizeUsed ? 1 : 0,
    centerUsed ? 1 : 0,
    eyes.used ? 1 : 0,
    backgroundUsed ? 1 : 0,
  ];

  const confidence: Confidence[] = [
    sharpConfidence,
    clipFraction > 0.12 ? "medium" : "high",
    "high",
    "medium",
    sizeUsed ? "medium" : "low",
    centerUsed ? "medium" : "low",
    eyes.confidence,
    backgroundUsed ? "medium" : "low",
  ];

  const raw: RawMeasures = {
    laplacianVar: usedLaplacian,
    meanLuma,
    clipFraction,
    lumaStd,
    colorfulness,
    subjectArea,
    centerDist,
    edgeRatio,
    eyeMode: eyes.mode,
    eyeQuality: eyes.quality,
    workWidth: outW,
    workHeight: outH,
  };

  const crop = suggestCrop(subject);
  if (centerValue > 0.7 && sizeValue > 0.68 && (!backgroundUsed || backgroundValue > 0.62)) {
    crop.useful = false;
  }

  return { values, mask, confidence, raw, subject, crop };
}

export function featureIndex(key: (typeof FEATURE_KEYS)[number]): number {
  return FEATURE_KEYS.indexOf(key);
}

function emptySubject() {
  return { found: false, x: 0, y: 0, w: 1, h: 1, cx: 0.5, cy: 0.5 };
}

function fitLongEdge(width: number, height: number, longEdge: number): { outW: number; outH: number } {
  const scale = longEdge / Math.max(width, height);
  return {
    outW: Math.max(1, Math.round(width * scale)),
    outH: Math.max(1, Math.round(height * scale)),
  };
}

function resizeArea(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  outW: number,
  outH: number,
): Float64Array {
  const acc = new Float64Array(outW * outH * 3);
  for (let y = 0; y < outH; y++) {
    const y0 = (y * height) / outH;
    const y1 = ((y + 1) * height) / outH;
    const iy0 = Math.floor(y0);
    const iy1 = Math.min(height, Math.max(iy0 + 1, Math.ceil(y1)));
    for (let x = 0; x < outW; x++) {
      const x0 = (x * width) / outW;
      const x1 = ((x + 1) * width) / outW;
      const ix0 = Math.floor(x0);
      const ix1 = Math.min(width, Math.max(ix0 + 1, Math.ceil(x1)));
      let r = 0;
      let g = 0;
      let b = 0;
      let n = 0;
      for (let yy = iy0; yy < iy1; yy++) {
        for (let xx = ix0; xx < ix1; xx++) {
          const si = (yy * width + xx) * 4;
          r += rgba[si];
          g += rgba[si + 1];
          b += rgba[si + 2];
          n++;
        }
      }
      const di = (y * outW + x) * 3;
      const denom = n || 1;
      acc[di] = r / denom;
      acc[di + 1] = g / denom;
      acc[di + 2] = b / denom;
    }
  }
  return acc;
}

function toGray(rgb: Float64Array): Float64Array {
  const gray = new Float64Array(rgb.length / 3);
  for (let i = 0; i < gray.length; i++) {
    gray[i] = 0.2126 * rgb[i * 3] + 0.7152 * rgb[i * 3 + 1] + 0.0722 * rgb[i * 3 + 2];
  }
  return gray;
}

function mean(values: Float64Array): number {
  let sum = 0;
  for (let i = 0; i < values.length; i++) sum += values[i];
  return sum / values.length;
}

function clipRate(gray: Float64Array): number {
  let clip = 0;
  for (let i = 0; i < gray.length; i++) {
    if (gray[i] < 8 || gray[i] > 247) clip++;
  }
  return clip / gray.length;
}

function stdev01(gray: Float64Array, meanLuma: number): number {
  let acc = 0;
  for (let i = 0; i < gray.length; i++) {
    const n = gray[i] / 255 - meanLuma;
    acc += n * n;
  }
  return Math.sqrt(acc / gray.length);
}

function haslerColorfulness(rgb: Float64Array): number {
  const n = rgb.length / 3;
  let sumRg = 0;
  let sumYb = 0;
  let sumRg2 = 0;
  let sumYb2 = 0;
  for (let i = 0; i < n; i++) {
    const r = rgb[i * 3];
    const g = rgb[i * 3 + 1];
    const b = rgb[i * 3 + 2];
    const rg = r - g;
    const yb = 0.5 * (r + g) - b;
    sumRg += rg;
    sumYb += yb;
    sumRg2 += rg * rg;
    sumYb2 += yb * yb;
  }
  const meanRg = sumRg / n;
  const meanYb = sumYb / n;
  const stdRg = Math.sqrt(Math.max(0, sumRg2 / n - meanRg * meanRg));
  const stdYb = Math.sqrt(Math.max(0, sumYb2 / n - meanYb * meanYb));
  return Math.sqrt(stdRg * stdRg + stdYb * stdYb) + 0.3 * Math.sqrt(meanRg * meanRg + meanYb * meanYb);
}

function subjectSaliency(rgb: Float64Array, width: number, height: number): Float64Array {
  const tuned = frequencyTunedSaliency(rgb, width, height);
  const border = borderContrast(rgb, width, height);
  const sal = new Float64Array(tuned.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const dx = (x + 0.5) / width - 0.5;
      const dy = (y + 0.5) / height - 0.5;
      const center = Math.exp(-(dx * dx + dy * dy) / (2 * 0.32 * 0.32));
      sal[i] = (0.45 * tuned[i] + 0.55 * border[i]) * (0.4 + 0.6 * center);
    }
  }
  return sal;
}

function frequencyTunedSaliency(rgb: Float64Array, width: number, height: number): Float64Array {
  const planes = [new Float64Array(width * height), new Float64Array(width * height), new Float64Array(width * height)];
  for (let i = 0; i < width * height; i++) {
    planes[0][i] = rgb[i * 3];
    planes[1][i] = rgb[i * 3 + 1];
    planes[2][i] = rgb[i * 3 + 2];
  }
  const blurred = planes.map((plane) => boxBlur(boxBlur(plane, width, height, 3), width, height, 3));
  const means = blurred.map((plane) => mean(plane));
  const sal = new Float64Array(width * height);
  let max = 0;
  for (let i = 0; i < sal.length; i++) {
    const dr = blurred[0][i] - means[0];
    const dg = blurred[1][i] - means[1];
    const db = blurred[2][i] - means[2];
    sal[i] = Math.sqrt(dr * dr + dg * dg + db * db);
    if (sal[i] > max) max = sal[i];
  }
  if (max > 0) for (let i = 0; i < sal.length; i++) sal[i] /= max;
  return sal;
}

function borderContrast(rgb: Float64Array, width: number, height: number): Float64Array {
  const band = Math.max(2, Math.round(Math.min(width, height) * 0.08));
  const samples: number[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (x >= band && y >= band && x < width - band && y < height - band) continue;
      samples.push(y * width + x);
    }
  }
  const channel = (offset: number) => {
    const values = samples.map((index) => rgb[index * 3 + offset]).sort((a, b) => a - b);
    return values[Math.floor(values.length / 2)] ?? 0;
  };
  const br = channel(0);
  const bg = channel(1);
  const bb = channel(2);
  const sal = new Float64Array(width * height);
  let max = 0;
  for (let i = 0; i < sal.length; i++) {
    const dr = rgb[i * 3] - br;
    const dg = rgb[i * 3 + 1] - bg;
    const db = rgb[i * 3 + 2] - bb;
    sal[i] = Math.sqrt(dr * dr + dg * dg + db * db);
    if (sal[i] > max) max = sal[i];
  }
  if (max > 0) for (let i = 0; i < sal.length; i++) sal[i] /= max;
  return sal;
}

function locateSubject(sal: Float64Array, width: number, height: number): Uint8Array | null {
  const seed = largestSaliencyBlob(sal, width, height);
  if (!seed) return null;
  return dilateMask(extendTowardSaliency(sal, seed, width, height), width, height, 3);
}

/**
 * Keep the salient core, then pull in nearby salient fur (ears, chest, paws)
 * that a single threshold left as a separate patch. The search stays inside
 * a tight window around that core so a bright background cannot take over.
 */
function extendTowardSaliency(sal: Float64Array, seed: Uint8Array, width: number, height: number): Uint8Array {
  const stats = maskStats(seed, width, height);
  if (!stats) return seed;
  const bw = stats.maxX - stats.minX + 1;
  const bh = stats.maxY - stats.minY + 1;
  const side = Math.min(16, Math.max(6, Math.round(Math.max(bw, bh) * 0.22)));
  const up = Math.min(36, Math.max(10, Math.round(bh * 0.62)));
  const down = Math.min(20, Math.max(6, Math.round(bh * 0.28)));
  const x0 = Math.max(0, stats.minX - side);
  const x1 = Math.min(width - 1, stats.maxX + side);
  const y0 = Math.max(0, stats.minY - up);
  const y1 = Math.min(height - 1, stats.maxY + down);
  const cut = percentile(sal, 0.58);
  const mask = new Uint8Array(seed);
  const qx = new Int16Array(width * height);
  const qy = new Int16Array(width * height);
  let head = 0;
  let tail = 0;
  for (let y = stats.minY; y <= stats.maxY; y++) {
    for (let x = stats.minX; x <= stats.maxX; x++) {
      if (!seed[y * width + x]) continue;
      qx[tail] = x;
      qy[tail] = y;
      tail++;
    }
  }
  while (head < tail) {
    const x = qx[head];
    const y = qy[head];
    head++;
    const neighbors = [
      [x - 1, y],
      [x + 1, y],
      [x, y - 1],
      [x, y + 1],
    ];
    for (const [nx, ny] of neighbors) {
      if (nx < x0 || ny < y0 || nx > x1 || ny > y1) continue;
      const next = ny * width + nx;
      if (mask[next] || sal[next] < cut) continue;
      mask[next] = 1;
      qx[tail] = nx;
      qy[tail] = ny;
      tail++;
    }
  }
  return mask;
}

function largestSaliencyBlob(sal: Float64Array, width: number, height: number): Uint8Array | null {
  const max = maxOf(sal);
  if (max < 1e-3) return null;
  const hist = new Uint32Array(256);
  for (let i = 0; i < sal.length; i++) {
    hist[Math.min(255, Math.floor((sal[i] / max) * 255))]++;
  }
  const otsuThreshold = (otsu(hist, sal.length) / 255) * max;
  const thresholds = [otsuThreshold, percentile(sal, 0.7), percentile(sal, 0.82)];
  for (const threshold of thresholds) {
    const chosen = pickBlob(sal, width, height, threshold);
    if (chosen) return refineSubjectMask(chosen, sal, width, height);
  }
  return null;
}

function refineSubjectMask(mask: Uint8Array, sal: Float64Array, width: number, height: number): Uint8Array {
  return tightenLooseBlob(mask, sal, width, height);
}

function tightenLooseBlob(mask: Uint8Array, sal: Float64Array, width: number, height: number): Uint8Array {
  const stats = maskStats(mask, width, height);
  if (!stats) return mask;
  const bw = stats.maxX - stats.minX + 1;
  const bh = stats.maxY - stats.minY + 1;
  const aspect = bw / Math.max(1, bh);
  if (aspect < 2.05 && aspect > 0.42) return mask;
  const values: number[] = [];
  for (let i = 0; i < mask.length; i++) if (mask[i]) values.push(sal[i]);
  values.sort((a, b) => a - b);
  for (const keep of [0.55, 0.35]) {
    const cut = values[Math.min(values.length - 1, Math.floor(values.length * (1 - keep)))] ?? 0;
    const binary = new Uint8Array(mask.length);
    for (let i = 0; i < mask.length; i++) if (mask[i] && sal[i] >= cut) binary[i] = 1;
    const labeled = labelComponents(binary, width, height);
    if (!labeled) continue;
    const next = new Uint8Array(mask.length);
    for (let i = 0; i < labeled.labels.length; i++) if (labeled.labels[i] === labeled.best) next[i] = 1;
    const nextStats = maskStats(next, width, height);
    if (!nextStats) continue;
    const fraction = nextStats.area / (width * height);
    if (fraction < 0.012) continue;
    const nbw = nextStats.maxX - nextStats.minX + 1;
    const nbh = nextStats.maxY - nextStats.minY + 1;
    if (nbw * nbh < bw * bh * 0.85) return next;
  }
  return mask;
}

function dilateMask(mask: Uint8Array, width: number, height: number, radius: number): Uint8Array {
  const out = new Uint8Array(mask.length);
  const r2 = radius * radius;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!mask[y * width + x]) continue;
      for (let dy = -radius; dy <= radius; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= height) continue;
        for (let dx = -radius; dx <= radius; dx++) {
          if (dx * dx + dy * dy > r2) continue;
          const xx = x + dx;
          if (xx < 0 || xx >= width) continue;
          out[yy * width + xx] = 1;
        }
      }
    }
  }
  return out;
}

function pickBlob(sal: Float64Array, width: number, height: number, threshold: number): Uint8Array | null {
  const binary = new Uint8Array(sal.length);
  let any = false;
  for (let i = 0; i < sal.length; i++) {
    if (sal[i] >= threshold) {
      binary[i] = 1;
      any = true;
    }
  }
  if (!any) return null;
  const labeled = labelComponents(binary, width, height);
  if (!labeled) return null;
  const blobs = new Map<number, MaskStat>();
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const id = labeled.labels[y * width + x];
      if (!id) continue;
      let blob = blobs.get(id);
      if (!blob) {
        blob = { area: 0, minX: x, minY: y, maxX: x, maxY: y, sumX: 0, sumY: 0 };
        blobs.set(id, blob);
      }
      blob.area++;
      blob.sumX += x;
      blob.sumY += y;
      if (x < blob.minX) blob.minX = x;
      if (y < blob.minY) blob.minY = y;
      if (x > blob.maxX) blob.maxX = x;
      if (y > blob.maxY) blob.maxY = y;
    }
  }
  const total = width * height;
  let bestId = 0;
  let bestArea = 0;
  for (const [id, blob] of blobs) {
    const fraction = blob.area / total;
    if (fraction < 0.035 || fraction > 0.9) continue;
    const bw = blob.maxX - blob.minX + 1;
    const bh = blob.maxY - blob.minY + 1;
    const aspect = bw / bh;
    if (fraction < 0.45 && (aspect > 3.2 || aspect < 0.31)) continue;
    let touches = 0;
    if (blob.minX <= 1) touches++;
    if (blob.minY <= 1) touches++;
    if (blob.maxX >= width - 2) touches++;
    if (blob.maxY >= height - 2) touches++;
    if (touches >= 4 && fraction > 0.8) continue;
    if (blob.area > bestArea) {
      bestArea = blob.area;
      bestId = id;
    }
  }
  if (!bestId) return null;
  const mask = new Uint8Array(sal.length);
  for (let i = 0; i < labeled.labels.length; i++) {
    if (labeled.labels[i] === bestId) mask[i] = 1;
  }
  return mask;
}

function percentile(values: Float64Array, p: number): number {
  const copy = Array.from(values);
  copy.sort((a, b) => a - b);
  const index = Math.min(copy.length - 1, Math.max(0, Math.floor(p * (copy.length - 1))));
  return copy[index];
}

interface MaskStat {
  area: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  sumX: number;
  sumY: number;
}

function maskStats(mask: Uint8Array | null, width: number, height: number): MaskStat | null {
  if (!mask) return null;
  let area = 0;
  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;
  let sumX = 0;
  let sumY = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!mask[y * width + x]) continue;
      area++;
      sumX += x;
      sumY += y;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  if (area === 0) return null;
  return { area, minX, minY, maxX, maxY, sumX, sumY };
}

function laplacianVariance(
  gray: Float64Array,
  width: number,
  height: number,
  mask: Uint8Array | null,
): { variance: number; count: number } {
  let sum = 0;
  let sum2 = 0;
  let count = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      if (mask && !mask[i]) continue;
      const v = gray[i - width] + gray[i - 1] - 4 * gray[i] + gray[i + 1] + gray[i + width];
      sum += v;
      sum2 += v * v;
      count++;
    }
  }
  if (count === 0) return { variance: 0, count: 0 };
  const m = sum / count;
  return { variance: sum2 / count - m * m, count };
}

function edgeRatioInside(
  gray: Float64Array,
  width: number,
  height: number,
  mask: Uint8Array,
): { ratio: number; insideMean: number; outsideFraction: number } {
  let inSum = 0;
  let inN = 0;
  let outSum = 0;
  let outN = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const mag = Math.abs(gray[i + 1] - gray[i - 1]) + Math.abs(gray[i + width] - gray[i - width]);
      if (mask[i]) {
        inSum += mag;
        inN++;
      } else {
        outSum += mag;
        outN++;
      }
    }
  }
  const insideMean = inN ? inSum / inN : 0;
  const outsideMean = outN ? outSum / outN : 0;
  const total = inN + outN;
  return {
    ratio: outsideMean / (insideMean + 1e-3),
    insideMean,
    outsideFraction: total ? outN / total : 0,
  };
}

interface EyeResult {
  value: number;
  used: boolean;
  confidence: Confidence;
  mode: EyeMode;
  quality: number;
}

function measureEyes(
  gray: Float64Array,
  width: number,
  height: number,
  stats: MaskStat | null,
  areaRatio: number,
): EyeResult {
  if (!stats || areaRatio < 0.08) {
    return { value: 0.5, used: false, confidence: "low", mode: areaRatio < 0.08 && stats ? "too-small" : "none", quality: 0 };
  }
  const yTop = stats.minY;
  const yBot = stats.minY + (stats.maxY - stats.minY) * 0.4;
  const local = boxBlur(gray, width, height, 4);
  const seeds = new Uint8Array(gray.length);
  for (let y = Math.max(1, Math.floor(yTop)); y < Math.min(height - 1, Math.ceil(yBot)); y++) {
    for (let x = Math.max(1, stats.minX); x <= Math.min(width - 2, stats.maxX); x++) {
      const i = y * width + x;
      const darker = local[i] - gray[i];
      const localMin =
        gray[i] <= gray[i - 1] && gray[i] <= gray[i + 1] && gray[i] <= gray[i - width] && gray[i] <= gray[i + width];
      if (localMin && darker > 16 && gray[i] < local[i] * 0.8 && gray[i] < 145) seeds[i] = 1;
    }
  }
  const blobs = componentList(seeds, width, height);
  const subjectW = stats.maxX - stats.minX + 1;
  const subjectH = stats.maxY - stats.minY + 1;
  const kept = blobs.filter((blob) => {
    const bw = blob.maxX - blob.minX + 1;
    const bh = blob.maxY - blob.minY + 1;
    if (blob.area < 1 || blob.area > 140) return false;
    if (bw > subjectW * 0.22 || bh > subjectH * 0.22) return false;
    const aspect = bw / bh;
    if (aspect < 0.35 || aspect > 2.8) return false;
    return true;
  });

  let bestQ = 0;
  let found = false;
  for (let a = 0; a < kept.length; a++) {
    for (let b = a + 1; b < kept.length; b++) {
      const dx = Math.abs(kept[a].cx - kept[b].cx);
      const dy = Math.abs(kept[a].cy - kept[b].cy);
      if (dx < subjectW * 0.12 || dx > subjectW * 0.58 || dy > subjectH * 0.14) continue;
      const midX = Math.round((kept[a].cx + kept[b].cx) / 2);
      const midY = Math.round((kept[a].cy + kept[b].cy) / 2);
      const mid = gray[midY * width + midX];
      const eyeLevel = Math.min(gray[Math.round(kept[a].cy) * width + Math.round(kept[a].cx)], gray[Math.round(kept[b].cy) * width + Math.round(kept[b].cx)]);
      if (mid < eyeLevel + 10) continue;
      const yAlign = 1 - dy / (subjectH * 0.14);
      const sepScore = 1 - Math.min(1, Math.abs(dx - subjectW * 0.28) / (subjectW * 0.22));
      const areaSim = Math.min(kept[a].area, kept[b].area) / Math.max(kept[a].area, kept[b].area);
      const quality = clamp01(0.4 * yAlign + 0.3 * sepScore + 0.3 * areaSim);
      if (quality > bestQ) {
        bestQ = quality;
        found = true;
      }
    }
  }
  if (found && bestQ >= 0.35) {
    return {
      value: clamp01(0.7 + 0.3 * bestQ),
      used: true,
      confidence: bestQ >= 0.55 ? "high" : "medium",
      mode: "pair",
      quality: bestQ,
    };
  }

  const single = kept.find((blob) => {
    const nx = (blob.cx - stats.minX) / subjectW;
    return nx > 0.18 && nx < 0.82;
  });
  if (single) {
    return { value: 0.46, used: true, confidence: "medium", mode: "single", quality: 0.3 };
  }
  return { value: 0.5, used: false, confidence: "low", mode: "none", quality: 0 };
}

interface Blob {
  area: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  cx: number;
  cy: number;
}

function componentList(binary: Uint8Array, width: number, height: number): Blob[] {
  const labeled = labelComponents(binary, width, height);
  if (!labeled) return [];
  const map = new Map<number, Blob & { sumX: number; sumY: number }>();
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const id = labeled.labels[y * width + x];
      if (!id) continue;
      let blob = map.get(id);
      if (!blob) {
        blob = { area: 0, minX: x, minY: y, maxX: x, maxY: y, cx: 0, cy: 0, sumX: 0, sumY: 0 };
        map.set(id, blob);
      }
      blob.area++;
      blob.sumX += x;
      blob.sumY += y;
      if (x < blob.minX) blob.minX = x;
      if (y < blob.minY) blob.minY = y;
      if (x > blob.maxX) blob.maxX = x;
      if (y > blob.maxY) blob.maxY = y;
    }
  }
  return [...map.values()].map((blob) => ({
    area: blob.area,
    minX: blob.minX,
    minY: blob.minY,
    maxX: blob.maxX,
    maxY: blob.maxY,
    cx: blob.sumX / blob.area,
    cy: blob.sumY / blob.area,
  }));
}

function labelComponents(
  binary: Uint8Array,
  width: number,
  height: number,
): { labels: Int32Array; best: number } | null {
  const parent = new Int32Array(width * height);
  for (let i = 0; i < parent.length; i++) parent[i] = i;
  const find = (a: number): number => {
    let root = a;
    while (parent[root] !== root) root = parent[root];
    while (parent[a] !== a) {
      const next = parent[a];
      parent[a] = root;
      a = next;
    }
    return root;
  };
  const unite = (a: number, b: number) => {
    const pa = find(a);
    const pb = find(b);
    if (pa !== pb) parent[pb] = pa;
  };
  let any = false;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (!binary[i]) continue;
      any = true;
      if (x > 0 && binary[i - 1]) unite(i, i - 1);
      if (y > 0 && binary[i - width]) unite(i, i - width);
    }
  }
  if (!any) return null;
  const labels = new Int32Array(binary.length);
  const area = new Map<number, number>();
  for (let i = 0; i < binary.length; i++) {
    if (!binary[i]) continue;
    const root = find(i);
    labels[i] = root + 1;
    area.set(root + 1, (area.get(root + 1) ?? 0) + 1);
  }
  let best = 0;
  let bestArea = 0;
  for (const [id, n] of area) {
    if (n > bestArea) {
      best = id;
      bestArea = n;
    }
  }
  return { labels, best };
}

function suggestCrop(subject: Extraction["subject"]): Extraction["crop"] {
  if (!subject.found) return { x: 0, y: 0, w: 1, h: 1, useful: false };
  let cw = Math.max(subject.w * 1.75, 0.42);
  let ch = Math.max(subject.h * 1.55, 0.42);
  const target = 4 / 5;
  if (cw / ch > target) ch = cw / target;
  else cw = ch * target;
  if (cw > 1 || ch > 1) {
    const k = Math.max(cw, ch);
    cw /= k;
    ch /= k;
    if (Math.abs(cw / ch - target) > 0.08) {
      if (cw / ch > target) cw = ch * target;
      else ch = cw / target;
      if (cw > 1 || ch > 1) return { x: 0, y: 0, w: 1, h: 1, useful: false };
    }
  }
  let x = subject.cx - cw / 2;
  let y = subject.cy - ch * 0.46;
  x = clamp(x, 0, 1 - cw);
  y = clamp(y, 0, 1 - ch);
  const area = cw * ch;
  const shift = Math.hypot(x + cw / 2 - 0.5, y + ch / 2 - 0.5);
  const useful = area < 0.86 || shift > 0.06;
  return { x, y, w: cw, h: ch, useful };
}

function sharp01(variance: number): number {
  return clamp01(1 / (1 + Math.exp(-(variance - 140) / 55)));
}

function exposure01(meanLuma: number, clipFraction: number): number {
  const sigma = 0.16;
  let score = Math.exp(-((meanLuma - 0.52) ** 2) / (2 * sigma * sigma));
  if (clipFraction > 0.04) score *= clamp(1 - (clipFraction - 0.04) / 0.3, 0.3, 1);
  return clamp01(score);
}

function contrast01(lumaStd: number): number {
  const low = clamp((lumaStd - 0.05) / 0.13, 0, 1);
  const highPenalty = lumaStd > 0.34 ? clamp((lumaStd - 0.34) / 0.16, 0, 0.4) : 0;
  return clamp01(low * (1 - highPenalty));
}

function size01(areaRatio: number): number {
  if (areaRatio >= 0.16) return clamp01(0.74 + 0.26 * clamp((areaRatio - 0.16) / 0.34, 0, 1));
  return clamp01((areaRatio / 0.16) * 0.74);
}

function boxBlur(src: Float64Array, width: number, height: number, radius: number): Float64Array {
  if (radius < 1) return src.slice();
  const tmp = new Float64Array(src.length);
  const dst = new Float64Array(src.length);
  const win = radius * 2 + 1;
  for (let y = 0; y < height; y++) {
    let sum = 0;
    for (let k = -radius; k <= radius; k++) sum += src[y * width + clampIndex(k, width)];
    for (let x = 0; x < width; x++) {
      tmp[y * width + x] = sum / win;
      sum -= src[y * width + clampIndex(x - radius, width)];
      sum += src[y * width + clampIndex(x + radius + 1, width)];
    }
  }
  for (let x = 0; x < width; x++) {
    let sum = 0;
    for (let k = -radius; k <= radius; k++) sum += tmp[clampIndex(k, height) * width + x];
    for (let y = 0; y < height; y++) {
      dst[y * width + x] = sum / win;
      sum -= tmp[clampIndex(y - radius, height) * width + x];
      sum += tmp[clampIndex(y + radius + 1, height) * width + x];
    }
  }
  return dst;
}

function otsu(hist: Uint32Array, total: number): number {
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0;
  let wB = 0;
  let maxVar = -1;
  let threshold = 0;
  for (let i = 0; i < 256; i++) {
    wB += hist[i];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += i * hist[i];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > maxVar) {
      maxVar = between;
      threshold = i;
    }
  }
  return threshold;
}

function maxOf(values: Float64Array): number {
  let max = 0;
  for (let i = 0; i < values.length; i++) if (values[i] > max) max = values[i];
  return max;
}

function clampIndex(value: number, length: number): number {
  if (value < 0) return 0;
  if (value >= length) return length - 1;
  return value;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function clamp01(value: number): number {
  return clamp(value, 0, 1);
}
