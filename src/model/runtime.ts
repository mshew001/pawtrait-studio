import * as ort from "onnxruntime-web/wasm";
import linearModelUrl from "../../public/models/appeal-linear-v0.onnx?url";
import { toNCHW224 } from "./imageTensor";
import { appealNarrative, buildFlagTips, buildNarrative, buildSuggestions } from "./narratives";
import { appealBand, modelWeights, scoreBand, scoreFormula } from "./score";
import type { Analysis, Extraction, ScoreSource } from "./types";

const IMAGE_MODEL_CACHE = "pawtrait-appeal-ea17c646";
const IMAGE_MODEL_MAX_BYTES = 25 * 1024 * 1024;

let configured = false;
let linearSession: Promise<ort.InferenceSession | null> | null = null;
let imageSession: Promise<ort.InferenceSession | null> | null = null;

export type ModelPhase = "idle" | "loading" | "ready" | "unavailable";

let phase: ModelPhase = "idle";

export function modelPhase(): ModelPhase {
  return phase;
}

function setPhase(next: ModelPhase): void {
  phase = next;
}

function configure(): void {
  if (configured) return;
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = `${import.meta.env.BASE_URL}ort/`;
  configured = true;
}

async function sessionFrom(url: string, maxBytes: number): Promise<ort.InferenceSession | null> {
  configure();
  const response = await fetch(url);
  if (!response.ok) return null;
  const buffer = await response.arrayBuffer();
  if (buffer.byteLength < 64 || buffer.byteLength > maxBytes) return null;
  if (new Uint8Array(buffer)[0] === 0x3c) return null;
  return ort.InferenceSession.create(buffer, { executionProviders: ["wasm"] });
}

function getLinearSession(): Promise<ort.InferenceSession | null> {
  linearSession ??= sessionFrom(linearModelUrl, 2 * 1024 * 1024).catch(() => null);
  return linearSession;
}

function imageModelUrl(): string {
  const path = `${import.meta.env.BASE_URL}models/appeal-image.onnx`;
  if (typeof location === "undefined") return path;
  return new URL(path, location.href).href;
}

function plausibleOnnx(buffer: ArrayBuffer): boolean {
  return buffer.byteLength >= 64 && buffer.byteLength <= IMAGE_MODEL_MAX_BYTES && new Uint8Array(buffer)[0] !== 0x3c;
}

async function readCachedModel(url: string): Promise<ArrayBuffer | null> {
  if (typeof caches === "undefined") return null;
  try {
    const cache = await caches.open(IMAGE_MODEL_CACHE);
    const hit = await cache.match(url);
    if (!hit) return null;
    const buffer = await hit.arrayBuffer();
    if (!plausibleOnnx(buffer)) return null;
    performance.mark?.("appeal-model-cache-hit");
    return buffer;
  } catch {
    return null;
  }
}

async function storeCachedModel(url: string, buffer: ArrayBuffer): Promise<void> {
  if (typeof caches === "undefined") return;
  try {
    const cache = await caches.open(IMAGE_MODEL_CACHE);
    await cache.put(
      url,
      new Response(buffer.slice(0), { headers: { "Content-Type": "application/octet-stream" } }),
    );
    const keys = await caches.keys();
    await Promise.all(
      keys.filter((key) => key.startsWith("pawtrait-appeal-") && key !== IMAGE_MODEL_CACHE).map((key) => caches.delete(key)),
    );
  } catch {
    // The cache is an optimization. Scoring still works from the bytes just fetched.
  }
}

async function loadImageSession(): Promise<ort.InferenceSession | null> {
  configure();
  const url = imageModelUrl();
  performance.mark?.("appeal-model-start");
  let buffer = await readCachedModel(url);
  if (!buffer) {
    const response = await fetch(url);
    if (!response.ok) return null;
    buffer = await response.arrayBuffer();
    if (!plausibleOnnx(buffer)) return null;
    performance.mark?.("appeal-model-network");
    await storeCachedModel(url, buffer);
  }
  performance.mark?.("appeal-model-bytes");
  const session = await ort.InferenceSession.create(buffer, { executionProviders: ["wasm"] });
  performance.mark?.("appeal-model-ready");
  try {
    performance.measure?.("appeal-model", "appeal-model-start", "appeal-model-ready");
  } catch {
    // Marks are for measurement. A missing mark must not fail the score.
  }
  return session;
}

function getImageSession(): Promise<ort.InferenceSession | null> {
  if (!imageSession) {
    setPhase("loading");
    imageSession = loadImageSession()
      .then((session) => {
        setPhase(session ? "ready" : "unavailable");
        return session;
      })
      .catch(() => {
        setPhase("unavailable");
        return null;
      });
  }
  return imageSession;
}

/** Download (or reuse the cached copy of) the appeal model. Does not run on page load. */
export function ensureImageModel(): Promise<void> {
  return getImageSession().then(() => undefined);
}

export async function scoreExtraction(
  extraction: Extraction,
  rgba?: Uint8ClampedArray,
  width?: number,
  height?: number,
): Promise<Analysis> {
  const formula = scoreFormula(extraction.values, extraction.mask, modelWeights());
  const image = rgba && width && height ? await scoreImageModel(rgba, width, height) : null;
  if (image) {
    const score = clampScore(image.score);
    return {
      score,
      scoreSource: "onnx",
      modelId: "appeal-image",
      extraction,
      suggestions: buildSuggestions(extraction),
      flagTips: image.flags ? buildFlagTips(image.flags) : [],
      narrative: appealNarrative(score),
      band: appealBand(score),
    };
  }

  const linear = await scoreLinearModel(extraction);
  const score = clampScore(linear ?? formula);
  const source: ScoreSource = linear === null ? "formula" : "onnx";
  return {
    score,
    scoreSource: source,
    modelId: source === "onnx" ? "classical-linear-v0" : "classical-linear-v0-formula",
    extraction,
    suggestions: buildSuggestions(extraction),
    flagTips: [],
    narrative: buildNarrative(extraction, score),
    band: scoreBand(score),
  };
}

async function scoreLinearModel(extraction: Extraction): Promise<number | null> {
  try {
    const session = await getLinearSession();
    if (!session) return null;
    const features = new ort.Tensor("float32", Float32Array.from(extraction.values), [1, 8]);
    const mask = new ort.Tensor("float32", Float32Array.from(extraction.mask), [1, 8]);
    const output = await session.run({ features, mask });
    const score = output.score;
    if (!score) return null;
    return Number(score.data[0]);
  } catch {
    return null;
  }
}

async function scoreImageModel(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): Promise<{ score: number; flags?: number[] } | null> {
  try {
    const session = await getImageSession();
    if (!session) return null;
    if (!session.inputNames.includes("image")) return null;
    const tensor = new ort.Tensor("float32", toNCHW224(rgba, width, height), [1, 3, 224, 224]);
    const output = await session.run({ image: tensor });
    const score = output.score;
    if (!score) return null;
    const flagsTensor = output.flags;
    const flags =
      flagsTensor && flagsTensor.data.length >= 12
        ? Array.from(flagsTensor.data, (value) => Number(value)).slice(0, 12)
        : undefined;
    return { score: Number(score.data[0]), flags };
  } catch {
    return null;
  }
}

function clampScore(score: number): number {
  if (!Number.isFinite(score)) return 0;
  return Math.min(100, Math.max(0, score));
}

export function prefetchModel(): void {
  void getLinearSession();
}
