import { PAWPULARITY_FLAGS } from "./imageTensor";
import { appealBand, featureLabels, modelWeights, scoreBand, scoreFormula } from "./score";
import { FEATURE_KEYS, type Analysis, type Extraction, type Suggestion } from "./types";

export function buildSuggestions(extraction: Extraction): Suggestion[] {
  const weight = modelWeights();
  const value = (key: (typeof FEATURE_KEYS)[number]) => extraction.values[FEATURE_KEYS.indexOf(key)];
  const used = (key: (typeof FEATURE_KEYS)[number]) => extraction.mask[FEATURE_KEYS.indexOf(key)] >= 0.5;
  const items: Suggestion[] = [];
  const raw = extraction.raw;

  if (used("sharpness") && value("sharpness") < 0.45) {
    items.push({
      id: "reshoot-sharp",
      title: "Retake it, don’t filter it",
      fix: null,
      impact: weight[0] * (1 - value("sharpness")),
      detail: `Subject sharpness (Laplacian variance ${raw.laplacianVar.toFixed(0)}) is well below the crisp band around 140. A filter cannot put detail back. Brace the camera and add light.`,
    });
  } else if (used("sharpness") && value("sharpness") < 0.7) {
    items.push({
      id: "sharpen",
      title: "A light sharpen",
      fix: "sharpen",
      impact: weight[0] * (1 - value("sharpness")),
      detail: `Edges are a little soft (Laplacian variance ${raw.laplacianVar.toFixed(0)}). A small unsharp mask helps a print; it will not rescue a blurry shot.`,
    });
  }

  if (used("exposure") && value("exposure") < 0.72) {
    const dark = raw.meanLuma < 0.52;
    items.push({
      id: "exposure",
      title: dark ? "Lift the exposure" : "Pull back the highlights",
      fix: "exposure",
      impact: weight[1] * (1 - value("exposure")),
      detail: `Mean brightness is ${raw.meanLuma.toFixed(2)} (target about 0.52). ${(raw.clipFraction * 100).toFixed(0)}% of pixels are clipped to black or white.`,
    });
  }

  if (used("contrast") && value("contrast") < 0.62) {
    items.push({
      id: "contrast",
      title: raw.lumaStd < 0.16 ? "Separate the tones" : "Ease harsh contrast",
      fix: "contrast",
      impact: weight[2] * (1 - value("contrast")),
      detail:
        raw.lumaStd < 0.16
          ? `Tonal spread is ${raw.lumaStd.toFixed(2)}. A gentle stretch will lift the animal off the background.`
          : `Tonal spread is ${raw.lumaStd.toFixed(2)}, which is harsh. Ease it so eyes are not just black dots.`,
    });
  }

  if (
    extraction.crop.useful &&
    ((used("size") && value("size") < 0.8) ||
      (used("centering") && value("centering") < 0.72) ||
      (used("background") && value("background") < 0.58))
  ) {
    const reasons: string[] = [];
    if (used("size") && value("size") < 0.8) reasons.push("the animal is small in the frame");
    if (used("centering") && value("centering") < 0.72) reasons.push("the subject sits off center");
    if (used("background") && value("background") < 0.58) reasons.push("the surroundings are as busy as the subject");
    items.push({
      id: "crop",
      title: "Crop in and recenter",
      fix: "crop",
      impact: Math.max(
        used("size") ? weight[4] * (1 - value("size")) : 0,
        used("centering") ? weight[5] * (1 - value("centering")) : 0,
        used("background") ? weight[7] * (1 - value("background")) : 0,
      ),
      detail: `A 4:5 crop is marked on the photo because ${reasons.join(" and ") || "the frame can be tighter"}. Moving closer is better if you can retake it. A crop does not add detail.`,
    });
  }

  if (used("eyes") && value("eyes") < 0.62) {
    items.push({
      id: "eyes",
      title: raw.eyeMode === "single" ? "Turn toward both eyes" : "Find the eyes",
      fix: null,
      impact: weight[6] * (1 - value("eyes")),
      detail:
        raw.eyeMode === "single"
          ? "Only one eye-like spot showed up. A more frontal angle usually gets a stronger response. This check is a hint, not a face detector."
          : "Eye contact did not read as a clear pair. Get both eyes in the light, facing the camera. Dark fur and side views fool this check.",
    });
  } else if (!used("eyes") && raw.eyeMode === "too-small") {
    items.push({
      id: "eyes-small",
      title: "Get closer before judging the eyes",
      fix: null,
      impact: 0.05,
      detail: "The subject is too small for the eye check, so that factor was left out of the score. Move closer.",
    });
  } else if (!used("eyes") && extraction.subject.found) {
    items.push({
      id: "eyes-unknown",
      title: "Eyes were not read",
      fix: null,
      impact: 0.04,
      detail:
        "No reliable eye pair was found, so eye contact was left out instead of dragging the score down. A frontal photo with catchlights is the fix if you retake it.",
    });
  }

  if (used("color") && value("color") < 0.42) {
    items.push({
      id: "color",
      title: "Bring back a little color",
      fix: "color",
      impact: weight[3] * (1 - value("color")),
      detail: `Colorfulness is ${raw.colorfulness.toFixed(0)} on the Hasler scale. Open shade usually looks kinder than a dark room. A small saturation lift is available with the pass.`,
    });
  }

  items.sort((a, b) => b.impact - a.impact);
  const top = items.slice(0, 3);
  if (!top.some((item) => item.fix === "crop")) {
    const crop = items.find((item) => item.fix === "crop");
    if (crop) top.push(crop);
  }
  return top;
}

const FLAG_TIPS: Array<{ index: number; high: boolean; text: string }> = [
  { index: 11, high: true, text: "Blur flag is high. Another photo will do more than a sharpen filter." },
  { index: 3, high: false, text: "Near flag is low, so the animal may be small in the frame." },
  { index: 9, high: true, text: "Occlusion flag is high. Something may be covering the animal." },
  { index: 1, high: false, text: "Eyes flag is low. A clearer view of the eyes is the usual next try." },
  { index: 2, high: false, text: "Face flag is low. The face may not be what the camera caught." },
  { index: 8, high: true, text: "Human flag is high. A person may be sharing the frame." },
  { index: 7, high: true, text: "Collage flag is high. This looks like more than one photo pasted together." },
  { index: 10, high: true, text: "Info flag is high. Text or a graphic may be on the photo." },
  { index: 6, high: true, text: "Group flag is high. More than one animal may be in the frame." },
];

/** Tips from the stronger flag heads (AUC about 0.74 and up). At most three. */
export function buildFlagTips(flags: readonly number[]): string[] {
  if (flags.length < PAWPULARITY_FLAGS.length) return [];
  const tips: string[] = [];
  for (const tip of FLAG_TIPS) {
    const value = flags[tip.index];
    if (!Number.isFinite(value)) continue;
    const hit = tip.high ? value >= 0.5 : value < 0.45;
    if (!hit) continue;
    tips.push(tip.text);
    if (tips.length === 3) break;
  }
  return tips;
}

export function appealNarrative(score: number): string {
  const band = appealBand(score);
  return `${band.label}. Compare this photo with your others. The number is not a forecast of clicks, adoptions, or gifts.`;
}

export function buildNarrative(extraction: Extraction, score: number): string {
  const band = scoreBand(score);
  const labels = featureLabels();
  let bestI = -1;
  let worstI = -1;
  for (let i = 0; i < extraction.mask.length; i++) {
    if (extraction.mask[i] < 0.5) continue;
    if (bestI < 0 || extraction.values[i] > extraction.values[bestI]) bestI = i;
    if (worstI < 0 || extraction.values[i] < extraction.values[worstI]) worstI = i;
  }
  if (bestI < 0 || worstI < 0) {
    return `${band.label}. Not enough of the photo could be measured.`;
  }
  return `${band.label}. The strongest part is ${labels[bestI].toLowerCase()}. The main drag is ${labels[worstI].toLowerCase()}.`;
}

export function analyzeWithFormula(extraction: Extraction): Analysis {
  const score = scoreFormula(extraction.values, extraction.mask, modelWeights());
  return {
    score,
    scoreSource: "formula",
    modelId: "classical-linear-v0",
    extraction,
    suggestions: buildSuggestions(extraction),
    flagTips: [],
    narrative: buildNarrative(extraction, score),
    band: scoreBand(score),
  };
}
