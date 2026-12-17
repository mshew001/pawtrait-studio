import weightsFile from "../../public/models/appeal-v0.json";
import { FEATURE_KEYS, type ScoreBand } from "./types";

export const MODEL_SPEC = weightsFile;

export function modelWeights(): number[] {
  return MODEL_SPEC.weights.slice();
}

export function featureLabels(): string[] {
  return MODEL_SPEC.labels.slice();
}

/** Transparent score: 100 * sum(w * f * m) / sum(w * m). Masked features drop out. */
export function scoreFormula(values: number[], mask: number[], weights: number[]): number {
  if (values.length !== weights.length || mask.length !== weights.length) {
    throw new Error("Feature, mask, and weight lengths must match.");
  }
  let num = 0;
  let den = 0;
  for (let i = 0; i < weights.length; i++) {
    const use = mask[i] >= 0.5 ? 1 : 0;
    num += values[i] * weights[i] * use;
    den += weights[i] * use;
  }
  if (den <= 1e-8) return 0;
  return (100 * num) / den;
}

export function scoreBand(score: number): ScoreBand {
  if (score >= 80) return { id: "ready", label: "Ready to share" };
  if (score >= 60) return { id: "workable", label: "Workable" };
  if (score >= 40) return { id: "fix", label: "Needs a fix" };
  return { id: "weak", label: "Weak ask" };
}

/**
 * Bands for the Pawpularity model. Its predictions sit near the training mean
 * (about 38) and are a weak relative signal, so these labels compare a photo
 * with a typical listing photo instead of calling it ready to publish.
 */
export function appealBand(score: number): ScoreBand {
  if (score >= 50) return { id: "ready", label: "Higher than a typical listing photo" };
  if (score >= 35) return { id: "workable", label: "Near a typical listing photo" };
  if (score >= 25) return { id: "fix", label: "Below a typical listing photo" };
  return { id: "weak", label: "Well below a typical listing photo" };
}

export const APPEAL_CAVEAT =
  "Trained on the 9,912 PetFinder Pawpularity photos. 5-fold CV RMSE 19.23, against 20.59 for a predict-the-mean baseline. A weak signal (R² about 0.13): a relative guide, not a precise prediction.";

export function assertWeightContract(): void {
  if (MODEL_SPEC.featureOrder.length !== FEATURE_KEYS.length) {
    throw new Error("Weight file feature order does not match the code.");
  }
  for (let i = 0; i < FEATURE_KEYS.length; i++) {
    if (MODEL_SPEC.featureOrder[i] !== FEATURE_KEYS[i]) {
      throw new Error(`Feature order mismatch at ${i}: ${MODEL_SPEC.featureOrder[i]}`);
    }
  }
  const sum = MODEL_SPEC.weights.reduce((a, b) => a + b, 0);
  if (Math.abs(sum - 1) > 1e-6) {
    throw new Error(`Weights sum to ${sum}, expected 1.`);
  }
}
