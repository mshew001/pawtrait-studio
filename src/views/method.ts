import { PAWPULARITY_FLAGS } from "../model/imageTensor";
import { ensureImageModel } from "../model/runtime";
import { APPEAL_CAVEAT, featureLabels, modelWeights } from "../model/score";
import { FEATURE_KEYS } from "../model/types";
import { analyzeCanvas, blobToBitmap, drawWorking } from "../photo";
import { SAMPLES, sampleUrl } from "../samples";
import { el } from "../ui";

export function mountMethod(root: HTMLElement): () => void {
  const bench = el("div", { class: "bench" }, ["Scoring the sample photos on this device…"]);
  const weights = modelWeights();
  const labels = featureLabels();
  let cancelled = false;

  root.append(
    el("article", { class: "page-narrow" }, [
      el("p", { class: "eyebrow" }, ["Method"]),
      el("h1", { id: "view-title" }, ["A score you can read"]),
      el("p", { class: "lede" }, [APPEAL_CAVEAT]),
      el("p", {}, [
        "The network is an EfficientNet-B0 (timm ra_in1k, Apache-2.0). It runs in this browser. The first score downloads about 16 MB and later visits use the cached copy. The crop box stays a classical measurement.",
      ]),
      el("p", {}, [
        "The full write-up, including every fold, is the ",
        el("a", { href: "/docs/model_card.md" }, ["model card"]),
        ".",
      ]),
      el("h2", {}, ["Cross-validation"]),
      cvTable(),
      el("p", { class: "fine" }, [
        "Out of fold, Pearson correlation is 0.385, Spearman is 0.323, and R² is 0.127. The exported file is one forward pass. Its out-of-fold RMSE is 19.30, a little worse than the 19.23 flip-TTA figure. Predicting the mean scores 20.59.",
      ]),
      el("h2", {}, ["The formula"]),
      el("p", {}, [
        "These weights are the on-page checks and the fallback if the appeal model does not start. They are not the Pawpularity score. Score = 100 × (sum of weight × feature × mask) / (sum of weight × mask). A mask of 0 drops that feature and renormalizes the rest, so a guess does not pretend to be a measurement.",
      ]),
      weightTable(labels, weights),
      el("h2", {}, ["Where the features come from"]),
      el("ul", {}, [
        el("li", {}, ["Sharpness is the variance of a Laplacian, a standard focus measure, taken inside the subject when one is found."]),
        el("li", {}, ["Exposure compares mean brightness with 0.52 and penalizes clipped blacks and whites."]),
        el("li", {}, ["Contrast is the spread of brightness. Color uses the Hasler and Süsstrunk colorfulness measure (2003)."]),
        el("li", {}, ["The subject box blends frequency-tuned saliency (Achanta et al., CVPR 2009) with contrast against the border, then pulls in nearby salient fur so the box follows the animal."]),
        el("li", {}, ["Eye contact looks for a dark pair in the upper part of that box, with a lighter gap between them. It is a heuristic. Dark fur, a side view, and small subjects make it abstain."]),
      ]),
      el("h2", {}, ["The model file"]),
      el("p", {}, [
        "appeal-image.onnx is the score you see. Input image, float32, NCHW [1, 3, 224, 224], stretched to 224 and normalized with ImageNet mean and standard deviation. Outputs are score in 0–100 and flags, float32 [1, 12], in this order:",
      ]),
      el("p", { class: "fine" }, [PAWPULARITY_FLAGS.join(", ")]),
      el("p", {}, [
        "The classical formula is still an ONNX graph, appeal-linear-v0.onnx, used only if the appeal model does not start. Inputs are features and mask, float32 [1, 8]. Output is score, float32 [1, 1].",
      ]),
      el("h2", {}, ["What the card does not claim"]),
      el("ul", {}, [
        el("li", {}, ["The best epoch was chosen on the same fold it is scored on, so the fold numbers are slightly optimistic."]),
        el("li", {}, ["Photos scored 90 or above are badly under-predicted (RMSE 48.17 on that slice)."]),
        el("li", {}, ["Species, breed, and lighting splits were not done. Pawpularity has no such labels."]),
      ]),
      el("h2", {}, ["Limits"]),
      el("ul", {}, [
        el("li", {}, ["The subject box can lock onto a bright object, a textured floor, or only part of the animal."]),
        el("li", {}, ["Global color and contrast describe the whole frame, so a gray road dominates a small animal."]),
        el("li", {}, ["The eye check can fire on buttons, nostrils, or fur markings. When it is unsure, it steps out of the score."]),
        el("li", {}, ["A non-pet picture still gets a number. This version does not classify species."]),
        el("li", {}, ["Filters do not restore a blurry photo. The suggestion in that case is to retake it."]),
      ]),
      el("h2", {}, ["Sample bench"]),
      el("p", { class: "fine" }, [
        "Computed just now in this browser. It shows that the score moves. It is not an accuracy number.",
      ]),
      bench,
    ]),
  );

  void runBench(bench, () => cancelled);
  return () => {
    cancelled = true;
  };
}

function cvTable(): HTMLElement {
  const table = el("table", { class: "weight-table" });
  table.append(
    el("tr", {}, [el("th", {}, ["Model"]), el("th", {}, ["Mean of folds"]), el("th", {}, ["OOF RMSE"])]),
    el("tr", {}, [el("td", {}, ["Predict the mean"]), el("td", {}, ["20.59"]), el("td", {}, ["20.59"])]),
    el("tr", {}, [el("td", {}, ["EfficientNet-B0, flip TTA"]), el("td", {}, ["19.23"]), el("td", {}, ["19.23"])]),
    el("tr", {}, [el("td", {}, ["EfficientNet-B0, single pass"]), el("td", {}, ["19.29"]), el("td", {}, ["19.30"])]),
  );
  return table;
}

function weightTable(labels: string[], weights: number[]): HTMLElement {
  const table = el("table", { class: "weight-table" });
  table.append(el("tr", {}, [el("th", {}, ["Feature"]), el("th", {}, ["Weight"])]));
  FEATURE_KEYS.forEach((_, index) => {
    table.append(el("tr", {}, [el("td", {}, [labels[index]]), el("td", {}, [weights[index].toFixed(2)])]));
  });
  return table;
}

async function runBench(bench: HTMLElement, cancelled: () => boolean): Promise<void> {
  bench.textContent = "Loading the appeal model…";
  await ensureImageModel();
  if (cancelled()) return;
  bench.textContent = "Scoring the sample photos on this device…";
  const rows: HTMLElement[] = [];
  for (const sample of SAMPLES) {
    if (cancelled()) return;
    try {
      const response = await fetch(sampleUrl(sample));
      const bitmap = await blobToBitmap(await response.blob());
      const canvas = drawWorking(bitmap);
      bitmap.close();
      const analysis = await analyzeCanvas(canvas);
      const weak = weakest(analysis.extraction.mask, analysis.extraction.values);
      rows.push(
        el("tr", {}, [
          el("td", {}, [sample.title]),
          el("td", {}, [String(Math.round(analysis.score))]),
          el("td", {}, [analysis.band.label]),
          el("td", {}, [weak]),
        ]),
      );
    } catch {
      rows.push(el("tr", {}, [el("td", {}, [sample.title]), el("td", { colspan: "3" }, ["Could not score"])]));
    }
  }
  if (cancelled()) return;
  const table = el("table", { class: "weight-table" });
  table.append(el("tr", {}, [el("th", {}, ["Photo"]), el("th", {}, ["Score"]), el("th", {}, ["Band"]), el("th", {}, ["Main drag"])]));
  for (const row of rows) table.append(row);
  bench.replaceChildren(table);
}

function weakest(mask: number[], values: number[]): string {
  const labels = featureLabels();
  let index = -1;
  for (let i = 0; i < values.length; i++) {
    if (mask[i] < 0.5) continue;
    if (index < 0 || values[i] < values[index]) index = i;
  }
  return index < 0 ? "—" : labels[index];
}
