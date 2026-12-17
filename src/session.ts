import { ensureImageModel, modelPhase } from "./model/runtime";
import { analyzeCanvas, drawWorking, fileToBitmap } from "./photo";
import { emptyPet } from "./pet";
import { sampleById, sampleUrl } from "./samples";
import { UserFacingError, displayFileName, MAX_FILES } from "./safeguards";
import { getState, newId, patch, persist, type PhotoItem } from "./store";
import type { Analysis } from "./model/types";

const canvases = new Map<string, HTMLCanvasElement>();
const analyses = new Map<string, Analysis>();

export function workingCanvas(id: string | null): HTMLCanvasElement | undefined {
  if (!id) return undefined;
  return canvases.get(id);
}

export function analysisFor(id: string | null): Analysis | undefined {
  if (!id) return undefined;
  return analyses.get(id);
}

export function bestPhotoId(): string | null {
  let best: string | null = null;
  let score = -1;
  for (const photo of getState().photos) {
    const analysis = analyses.get(photo.id);
    if (analysis && analysis.score > score) {
      score = analysis.score;
      best = photo.id;
    }
  }
  return best;
}

export async function loadFiles(files: File[]): Promise<void> {
  const list = [...files].slice(0, MAX_FILES);
  const extra = files.length > MAX_FILES ? "Only the first 4 photos were scored." : "";
  await loadItems(list.map((file) => ({ label: displayFileName(file.name), file })), extra, null);
}

export async function loadSamples(ids: string[]): Promise<void> {
  const samples = ids.map((id) => sampleById(id)).filter((sample) => sample !== undefined);
  if (!samples.length) return;
  patch({ busy: true, busyLabel: "Opening sample photos…", error: "" });
  try {
    const items = [];
    for (const sample of samples) {
      const response = await fetch(sampleUrl(sample));
      if (!response.ok) throw new UserFacingError("A sample photo could not be loaded.");
      const blob = await response.blob();
      const file = new File([blob], `${sample.id}.jpg`, { type: blob.type || "image/jpeg" });
      items.push({ label: sample.title, file, sampleId: sample.id });
    }
    await loadItems(items, "", samples[0].id);
  } catch (error) {
    patch({
      busy: false,
      busyLabel: "",
      error: error instanceof UserFacingError ? error.message : "The sample photos could not be opened.",
    });
  }
}

async function loadItems(
  items: Array<{ label: string; file: File; sampleId?: string }>,
  extra: string,
  petSampleId: string | null,
): Promise<void> {
  if (modelPhase() !== "ready") {
    patch({ busy: true, busyLabel: "Loading the appeal model…", error: "" });
  }
  await ensureImageModel();
  const photos: PhotoItem[] = [];
  const problems: string[] = [];
  let bestSample = petSampleId;
  let bestScore = -1;
  for (let index = 0; index < items.length; index++) {
    const item = items[index];
    patch({ busy: true, busyLabel: `Scoring ${index + 1} of ${items.length}…` });
    try {
      const bitmap = await fileToBitmap(item.file);
      const canvas = drawWorking(bitmap);
      bitmap.close();
      const analysis = await analyzeCanvas(canvas);
      const id = newId();
      canvases.set(id, canvas);
      analyses.set(id, analysis);
      const blobUrl = item.sampleId ? sampleUrl(sampleById(item.sampleId)!) : URL.createObjectURL(item.file);
      photos.push({
        id,
        label: item.label,
        blobUrl,
        width: canvas.width,
        height: canvas.height,
        sampleId: item.sampleId,
      });
      if (item.sampleId && analysis.score > bestScore) {
        bestScore = analysis.score;
        bestSample = item.sampleId;
      }
    } catch (error) {
      const message = error instanceof UserFacingError ? error.message : "That photo could not be scored.";
      problems.push(`${item.label}: ${message}`);
    }
  }
  if (!photos.length) {
    patch({
      busy: false,
      busyLabel: "",
      error: problems.join(" ") || "No photo was added.",
    });
    return;
  }
  for (const photo of getState().photos) {
    if (photo.blobUrl.startsWith("blob:")) URL.revokeObjectURL(photo.blobUrl);
    canvases.delete(photo.id);
    analyses.delete(photo.id);
  }
  const sample = sampleById(bestSample ?? undefined);
  const nextPet = sample ? { ...sample.pet } : getState().pet;
  patch({
    photos,
    activePhotoId: photos[0]?.id ?? null,
    busy: false,
    busyLabel: "",
    error: problems.join(" "),
    notice: [extra, photos.length > 1 ? "The highest score is marked." : ""].filter(Boolean).join(" "),
    pet: photos.length ? nextPet : getState().pet,
    formGeneration: getState().formGeneration + (sample ? 1 : 0),
    draftCampaignId: newId(),
    fixes: { crop: false, exposure: false, contrast: false, sharpen: false, color: false },
  });
  if (!photos.length && !problems.length) {
    patch({ error: "No photo was added.", pet: emptyPet() });
  }
  persist();
}

export function selectPhoto(id: string): void {
  const photo = getState().photos.find((item) => item.id === id);
  if (!photo) return;
  const sample = sampleById(photo.sampleId);
  patch({
    activePhotoId: id,
    pet: sample ? { ...sample.pet } : getState().pet,
    formGeneration: sample ? getState().formGeneration + 1 : getState().formGeneration,
  });
  if (sample) persist();
}
