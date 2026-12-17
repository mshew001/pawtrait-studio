/**
 * Load appeal-image.onnx with onnxruntime and check one input.
 * Usage: node scripts/smoke-appeal.mjs [float32 NCHW file]
 * With no file, the input is a flat mid-gray image after ImageNet normalization.
 */
import { readFileSync } from "node:fs";
import * as ort from "onnxruntime-web/wasm";

ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = new URL("../node_modules/onnxruntime-web/dist/", import.meta.url).href;

const modelPath = new URL("../public/models/appeal-image.onnx", import.meta.url);
const model = readFileSync(modelPath);
const session = await ort.InferenceSession.create(model);
const inputName = session.inputNames[0];
const outputNames = session.outputNames;

const data = new Float32Array(1 * 3 * 224 * 224);
const binPath = process.argv[2];
if (binPath) {
  const bin = readFileSync(binPath);
  if (bin.byteLength !== data.byteLength) {
    throw new Error(`Expected ${data.byteLength} bytes, got ${bin.byteLength}`);
  }
  data.set(new Float32Array(bin.buffer, bin.byteOffset, data.length));
} else {
  const mean = [0.485, 0.456, 0.406];
  const std = [0.229, 0.224, 0.225];
  for (let c = 0; c < 3; c++) {
    data.fill((0.5 - mean[c]) / std[c], c * 224 * 224, (c + 1) * 224 * 224);
  }
}

const started = performance.now();
const output = await session.run({ [inputName]: new ort.Tensor("float32", data, [1, 3, 224, 224]) });
const elapsed = performance.now() - started;
const score = output.score ?? output.appeal_score;
const flags = output.flags ?? output.flag_probs;
if (!score || !flags) throw new Error(`Missing outputs. Names: ${outputNames.join(", ")}`);
const scoreValue = Number(score.data[0]);
const flagValues = Array.from(flags.data, (value) => Number(value));
if (score.dims.length !== 2 || score.dims[0] !== 1 || score.dims[1] !== 1) {
  throw new Error(`score shape ${score.dims.join("x")}`);
}
if (flags.dims.length !== 2 || flags.dims[0] !== 1 || flags.dims[1] !== 12) {
  throw new Error(`flags shape ${flags.dims.join("x")}`);
}
if (!(scoreValue >= 0 && scoreValue <= 100)) throw new Error(`score out of range: ${scoreValue}`);
if (flagValues.length !== 12 || flagValues.some((value) => value < 0 || value > 1)) {
  throw new Error("flags are not 12 probabilities");
}
console.log(
  JSON.stringify({
    input: inputName,
    outputs: outputNames,
    scoreShape: score.dims,
    flagsShape: flags.dims,
    score: Number(scoreValue.toFixed(4)),
    runMs: Number(elapsed.toFixed(1)),
  }),
);
