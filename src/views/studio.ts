import { FEATURE_KEYS } from "../model/types";
import { featureLabels } from "../model/score";
import { analyzeCanvas, applyFixes, variantCanvas } from "../photo";
import { loadCampaign, saveCampaign } from "../campaign";
import { canvasJpegBlob, downloadCanvas, drawCard } from "../render/card";
import { sampleById } from "../samples";
import { cleanText } from "../safeguards";
import { APPEAL_CAVEAT } from "../model/score";
import { analysisFor, bestPhotoId, loadFiles, loadSamples, selectPhoto, workingCanvas } from "../session";
import { getState, newId, patch, persist, subscribe } from "../store";
import { NEEDS, SPECIES, petName, type PetDetails } from "../pet";
import { TEMPLATES, emptyFixes, type Fixes, type TemplateId } from "../templates";
import { el, svgEl } from "../ui";

export function mountStudio(root: HTMLElement): () => void {
  const empty = el("section", { class: "empty-studio" });
  const work = el("section", { class: "work" });
  const frame = el("div", { class: "frame" });
  const img = el("img", { alt: "The photo being scored" });
  const crop = el("div", { class: "crop-box", title: "Subject the score used" });
  const film = el("div", { class: "film", role: "list" });
  const stressOut = el("div", { class: "stress-out", "aria-live": "polite" });
  const scoreBox = el("div", { class: "score-box", "aria-live": "polite" });
  const factors = el("div", { class: "factors" });
  const suggestions = el("div", { class: "suggestions" });
  const form = el("form", { class: "pet-form" });
  const templates = el("div", { class: "templates", role: "radiogroup" });
  const card = el("canvas", { class: "card-preview", "aria-label": "Share card preview" }) as HTMLCanvasElement;
  const actions = el("div", { class: "action-row" });
  const status = el("p", { class: "status", "aria-live": "polite" });
  const credit = el("p", { class: "credit" });

  const compare = el("button", { class: "btn secondary", type: "button" }, ["Compare the sample photos"]);
  compare.addEventListener("click", () => void loadSamples(["tabby-blue", "ginger-far", "cream-dog", "sleeping-cat"]));

  empty.append(
    el("p", { class: "eyebrow" }, ["On this device"]),
    el("h1", {}, ["Score a photo"]),
    el("p", { class: "lede" }, [
      "Drop a JPEG, PNG, or WebP, up to 8 MB and 20 megapixels. You can add four at once. Nothing is uploaded.",
    ]),
    filePicker("Choose photos"),
    compare,
  );

  frame.append(img, crop);
  const stage = el("div", { class: "stage" }, [
    frame,
    credit,
    film,
    el("div", { class: "stress" }, [
      el("p", {}, ["Sensitivity check"]),
      button("Soften", () => void stress("blur")),
      button("Darken", () => void stress("dark")),
      button("Blow out", () => void stress("hot")),
    ]),
    stressOut,
  ]);

  const fields = buildForm(form, () => void redraw());
  work.append(
    stage,
    el("div", { class: "panel" }, [
      el("h1", { class: "studio-title" }, ["This photo"]),
      scoreBox,
      factors,
      suggestions,
      el("h2", {}, ["The listing"]),
      form,
      el("h2", {}, ["Card"]),
      templates,
      card,
      actions,
      status,
    ]),
  );
  const again = filePicker("Score different photos", "text-link");
  again.hidden = true;
  root.append(status, empty, work, again);

  let formGen = -1;
  let drawing = false;
  let redrawPending = false;

  async function redraw(): Promise<void> {
    const state = getState();
    const analysis = analysisFor(state.activePhotoId);
    const source = workingCanvas(state.activePhotoId);
    if (!analysis || !source) return;
    if (drawing) {
      redrawPending = true;
      return;
    }
    drawing = true;
    const photo = state.photos.find((item) => item.id === state.activePhotoId);
    const edited =
      state.premium && hasFix(state.fixes) ? applyFixes(source, analysis, state.fixes) : source;
    try {
      await drawCard(card, {
        photo: edited,
        photoWidth: edited.width,
        photoHeight: edited.height,
        pet: state.pet,
        score: analysis.score,
        template: state.template,
        sample: sampleById(photo?.sampleId),
      });
    } finally {
      drawing = false;
      if (redrawPending) {
        redrawPending = false;
        void redraw();
      }
    }
  }

  async function stress(kind: "blur" | "dark" | "hot"): Promise<void> {
    const source = workingCanvas(getState().activePhotoId);
    const original = analysisFor(getState().activePhotoId);
    if (!source || !original) return;
    stressOut.replaceChildren("Scoring the altered copy…");
    const altered = await analyzeCanvas(variantCanvas(source, kind));
    const name = kind === "blur" ? "Softened" : kind === "dark" ? "Darkened" : "Blown out";
    stressOut.replaceChildren(
      `${name}: ${Math.round(altered.score)} · original ${Math.round(original.score)}. ${altered.narrative}`,
    );
  }

  function paint(): void {
    const state = getState();
    const hasPhotos = state.photos.length > 0;
    empty.hidden = hasPhotos;
    work.hidden = !hasPhotos;
    again.hidden = !hasPhotos;
    status.textContent = state.busy ? state.busyLabel : [state.error, state.notice].filter(Boolean).join(" ");
    if (!hasPhotos) return;
    const photo = state.photos.find((item) => item.id === state.activePhotoId) ?? state.photos[0];
    const analysis = analysisFor(photo.id);
    img.src = photo.blobUrl;
    img.alt = photo.sampleId ? `Sample photo: ${photo.label}` : "Uploaded pet photo";
    const sample = sampleById(photo.sampleId);
    credit.replaceChildren();
    if (sample) {
      credit.append(
        "Photo: ",
        link(sample.photographer, sample.sourceUrl),
        `, ${sample.license}. `,
        link("License", sample.licenseUrl),
        ". The name and story are fictional.",
      );
    } else {
      credit.textContent = "Your photo stays in this browser.";
    }
    paintFilm(film, state.photos, photo.id);
    if (analysis) {
      const subject = analysis.extraction.subject;
      crop.hidden = !subject.found;
      if (subject.found) {
        crop.style.left = `${subject.x * 100}%`;
        crop.style.top = `${subject.y * 100}%`;
        crop.style.width = `${subject.w * 100}%`;
        crop.style.height = `${subject.h * 100}%`;
      }
      scoreBox.dataset.band = analysis.band.id;
      paintScore(scoreBox, analysis);
      paintFactors(factors, analysis);
      paintSuggestions(suggestions, analysis);
    }
    if (formGen !== state.formGeneration) {
      fillForm(fields, state.pet);
      formGen = state.formGeneration;
    }
    paintTemplates(templates, state.template, state.premium);
    paintActions(actions, state.premium, state.template);
    void redraw();
  }

  const unsub = subscribe(paint);
  paint();
  return () => unsub();
}

function filePicker(label: string, className = "drop"): HTMLLabelElement {
  const input = el("input", { type: "file", accept: "image/jpeg,image/png,image/webp", multiple: "true" });
  input.addEventListener("change", () => {
    const files = [...(input.files ?? [])];
    input.value = "";
    if (files.length) void loadFiles(files);
  });
  return el("label", { class: className }, [input, el("span", {}, [label])]);
}

function button(label: string, onClick: () => void): HTMLButtonElement {
  const node = el("button", { type: "button", class: "btn secondary" }, [label]);
  node.addEventListener("click", onClick);
  return node;
}

function link(text: string, href: string): HTMLAnchorElement {
  return el("a", { href, rel: "noreferrer", target: "_blank" }, [text]);
}

function paintFilm(film: HTMLElement, photos: { id: string; label: string; blobUrl: string }[], activeId: string): void {
  film.replaceChildren();
  const best = bestPhotoId();
  for (const photo of photos) {
    const item = el("button", { type: "button", class: photo.id === activeId ? "film-item is-active" : "film-item" }, [
      el("img", { src: photo.blobUrl, alt: "" }),
      el("span", {}, [photo.id === best && photos.length > 1 ? `${photo.label} · strongest` : photo.label]),
    ]);
    item.addEventListener("click", () => selectPhoto(photo.id));
    film.append(item);
  }
}

function paintScore(box: HTMLElement, analysis: NonNullable<ReturnType<typeof analysisFor>>): void {
  const rounded = Math.round(analysis.score);
  const appeal = analysis.modelId === "appeal-image";
  const engine = appeal
    ? "onnxruntime-web · appeal-image"
    : analysis.scoreSource === "onnx"
      ? "onnxruntime-web · classical-linear-v0"
      : "Same formula in the page, because the model file did not run.";
  const caveat = appeal
    ? APPEAL_CAVEAT
    : "This number is the classical photo check. The Pawpularity model did not run for this photo.";
  box.replaceChildren(
    svgEl("ring", rounded),
    el("div", {}, [
      el("p", { class: "score-number" }, [String(rounded)]),
      el("p", { class: "score-band" }, [analysis.band.label]),
      el("p", {}, [analysis.narrative]),
      el("p", { class: "fine" }, [caveat]),
      el("p", { class: "fine" }, [engine]),
    ]),
  );
}

function paintFactors(box: HTMLElement, analysis: NonNullable<ReturnType<typeof analysisFor>>): void {
  const labels = featureLabels();
  const appeal = analysis.modelId === "appeal-image";
  box.replaceChildren(el("h2", {}, [appeal ? "On-page measurements" : "What the score used"]));
  if (appeal) {
    box.append(el("p", { class: "fine" }, ["These bars are classical checks. They are not the inside of the Pawpularity model."]));
  }
  FEATURE_KEYS.forEach((_, index) => {
    const used = analysis.extraction.mask[index] >= 0.5;
    const value = analysis.extraction.values[index];
    const row = el("div", { class: "factor" }, [
      el("div", { class: "factor-top" }, [
        el("span", {}, [labels[index]]),
        el("span", {}, [used ? String(Math.round(value * 100)) : "Left out"]),
      ]),
    ]);
    if (used) {
      const track = el("div", { class: "track" }, [el("span", { style: `width:${Math.round(value * 100)}%` })]);
      row.append(track);
    }
    row.append(el("p", { class: "fine" }, [used ? bandNote(value) : "The check was not confident, so it does not move the score."]));
    box.append(row);
  });
  const raw = analysis.extraction.raw;
  const details = el("details", {}, [
    el("summary", {}, ["Measurements"]),
    el("p", { class: "fine" }, [
      `Laplacian variance ${raw.laplacianVar.toFixed(0)}. Mean brightness ${raw.meanLuma.toFixed(2)}. Clipped pixels ${(raw.clipFraction * 100).toFixed(0)}%. Tonal spread ${raw.lumaStd.toFixed(2)}. Colorfulness ${raw.colorfulness.toFixed(0)}. Subject area ${(raw.subjectArea * 100).toFixed(0)}%. Eye check: ${raw.eyeMode}.`,
    ]),
  ]);
  box.append(details);
}

function bandNote(value: number): string {
  if (value >= 0.75) return "In a good band.";
  if (value >= 0.5) return "Usable, with room to improve.";
  return "This is pulling the score down.";
}

function paintSuggestions(box: HTMLElement, analysis: NonNullable<ReturnType<typeof analysisFor>>): void {
  const lines = analysis.suggestions.map((item) => `${item.title}. ${item.detail}`);
  box.replaceChildren(el("h2", {}, ["What to try"]));
  if (analysis.modelId === "appeal-image") {
    box.append(el("p", { class: "fine" }, ["From the model’s composition flags. They are probabilities, not facts."]));
    const tips = analysis.flagTips.length
      ? analysis.flagTips
      : ["No strong flag stood out. Compare photos with each other rather than treating one score as a forecast."];
    for (const tip of tips) box.append(el("article", { class: "suggestion" }, [el("p", {}, [tip])]));
    if (lines.length) box.append(el("h2", {}, ["On-page checks"]));
  }
  if (!lines.length && analysis.modelId !== "appeal-image") {
    box.append(el("p", {}, ["Nothing urgent. The photo is already in a good band."]));
    return;
  }
  for (const line of lines) box.append(el("article", { class: "suggestion" }, [el("p", {}, [line])]));
}

interface FormFields {
  name: HTMLInputElement;
  species: HTMLSelectElement;
  age: HTMLInputElement;
  city: HTMLInputElement;
  rescuer: HTMLInputElement;
  goal: HTMLInputElement;
  raised: HTMLInputElement;
  need: HTMLSelectElement;
  story: HTMLTextAreaElement;
}

function buildForm(form: HTMLFormElement, onEdit: () => void): FormFields {
  const fields: FormFields = {
    name: input("text", "Pet name"),
    species: select(SPECIES),
    age: input("text", "Age"),
    city: input("text", "City"),
    rescuer: input("text", "Rescuer or shelter"),
    goal: input("number", "Goal in USD, 0 if adoption only"),
    raised: input("number", "Already raised, USD"),
    need: select(NEEDS),
    story: document.createElement("textarea"),
  };
  fields.story.maxLength = 500;
  fields.story.rows = 4;
  fields.name.maxLength = 40;
  fields.age.maxLength = 20;
  fields.city.maxLength = 40;
  fields.rescuer.maxLength = 80;
  fields.goal.min = "0";
  fields.raised.min = "0";
  const rows: Array<[string, HTMLElement]> = [
    ["Name", fields.name],
    ["Species", fields.species],
    ["Age", fields.age],
    ["City", fields.city],
    ["Rescuer or shelter", fields.rescuer],
    ["Goal (USD)", fields.goal],
    ["Already raised", fields.raised],
    ["Ask", fields.need],
    ["Story", fields.story],
  ];
  for (const [label, control] of rows) {
    const id = `pet-${label.toLowerCase().replace(/[^a-z]+/g, "-")}`;
    control.id = id;
    form.append(el("label", { for: id }, [label]), control);
  }
  const write = () => {
    const pet = readForm(fields);
    getState().pet = pet;
    persist();
    onEdit();
  };
  form.addEventListener("input", write);
  return fields;
}

function fillForm(fields: FormFields, pet: PetDetails): void {
  fields.name.value = pet.name;
  fields.species.value = pet.species;
  fields.age.value = pet.age;
  fields.city.value = pet.city;
  fields.rescuer.value = pet.rescuer;
  fields.goal.value = String(pet.goal);
  fields.raised.value = String(pet.raised);
  fields.need.value = pet.need;
  fields.story.value = pet.story;
}

function readForm(fields: FormFields): PetDetails {
  const goal = Number(fields.goal.value);
  const raised = Number(fields.raised.value);
  return {
    name: cleanText(fields.name.value, 40),
    species: (SPECIES as readonly string[]).includes(fields.species.value) ? (fields.species.value as PetDetails["species"]) : "Cat",
    age: cleanText(fields.age.value, 20),
    city: cleanText(fields.city.value, 40),
    rescuer: cleanText(fields.rescuer.value, 80),
    goal: Number.isFinite(goal) ? Math.max(0, Math.min(100000, goal)) : 0,
    raised: Number.isFinite(raised) ? Math.max(0, Math.min(100000, raised)) : 0,
    need: (NEEDS as readonly string[]).includes(fields.need.value) ? (fields.need.value as PetDetails["need"]) : "Medical care",
    story: cleanText(fields.story.value, 500, true),
  };
}

function input(type: string, label: string): HTMLInputElement {
  const node = document.createElement("input");
  node.type = type;
  node.autocomplete = "off";
  node.setAttribute("aria-label", label);
  return node;
}

function select(options: readonly string[]): HTMLSelectElement {
  const node = document.createElement("select");
  for (const option of options) node.append(el("option", { value: option }, [option]));
  return node;
}

function paintTemplates(box: HTMLElement, current: TemplateId, premium: boolean): void {
  box.replaceChildren();
  for (const template of TEMPLATES) {
    const locked = template.premium && !premium;
    const node = el("button", {
      type: "button",
      class: template.id === current ? "template is-active" : "template",
      "aria-pressed": template.id === current ? "true" : "false",
    }, [
      el("strong", {}, [template.name]),
      el("span", {}, [locked ? `${template.detail} Studio Pass.` : template.detail]),
    ]);
    node.addEventListener("click", () => {
      patch({ template: template.id });
      persist();
    });
    box.append(node);
  }
}

function paintActions(box: HTMLElement, premium: boolean, template: TemplateId): void {
  box.replaceChildren();
  const download = el("button", { type: "button", class: "btn" }, [
    template !== "classic" && !premium ? "Pass required to download this layout" : "Download card",
  ]);
  download.addEventListener("click", () => {
    if (template !== "classic" && !premium) {
      location.hash = "#/checkout?kind=pass";
      return;
    }
    const pet = getState().pet;
    downloadCanvas(document.querySelector(".card-preview") as HTMLCanvasElement, `${slug(petName(pet))}-pawtrait.png`);
  });
  const save = el("button", { type: "button", class: "btn secondary" }, ["Save a page on this device"]);
  save.addEventListener("click", () => void savePage());
  const pass = el("button", { type: "button", class: "btn pine" }, [
    premium ? "Studio Pass is on" : "Get the $4 Studio Pass",
  ]);
  pass.disabled = premium;
  pass.addEventListener("click", () => {
    location.hash = "#/checkout?kind=pass";
  });
  box.append(download, save, pass);
  if (!premium) {
    box.append(el("p", { class: "fine" }, ["Fixes, the other layouts, and the poster download are part of the pass. The classic card is free."]));
  } else {
    const fixes = getState().fixes;
    const row = el("div", { class: "fix-row" });
    for (const key of ["crop", "exposure", "contrast", "sharpen", "color"] as const) {
      const id = `fix-${key}`;
      const checkbox = el("input", { type: "checkbox", id });
      checkbox.checked = fixes[key];
      checkbox.addEventListener("change", () => {
        const next: Fixes = { ...getState().fixes, [key]: checkbox.checked };
        patch({ fixes: next });
      });
      row.append(el("label", { for: id }, [checkbox, ` ${labelFix(key)}`]));
    }
    const reset = el("button", { type: "button", class: "btn secondary" }, ["Clear fixes"]);
    reset.addEventListener("click", () => patch({ fixes: emptyFixes() }));
    box.append(el("p", {}, ["Apply the fixes on the card:"]), row, reset);
  }
}

function labelFix(key: keyof Fixes): string {
  if (key === "crop") return "Use the crop";
  if (key === "exposure") return "Exposure";
  if (key === "contrast") return "Contrast";
  if (key === "sharpen") return "Sharpen";
  return "Color";
}

function hasFix(fixes: Fixes): boolean {
  return fixes.crop || fixes.exposure || fixes.contrast || fixes.sharpen || fixes.color;
}

async function savePage(): Promise<void> {
  const state = getState();
  const analysis = analysisFor(state.activePhotoId);
  const source = workingCanvas(state.activePhotoId);
  const preview = document.querySelector(".card-preview") as HTMLCanvasElement | null;
  if (!analysis || !source || !preview) return;
  const photo = state.photos.find((item) => item.id === state.activePhotoId);
  const edited = state.premium && hasFix(state.fixes) ? applyFixes(source, analysis, state.fixes) : source;
  const blob = await canvasJpegBlob(edited);
  const id = state.draftCampaignId || newId();
  const existing = await loadCampaign(id).catch(() => null);
  const sponsorMatched = Boolean(existing?.sponsorMatched || state.sponsorMatched.includes(id));
  await saveCampaign({
    id,
    created: existing?.created ?? Date.now(),
    pet: state.pet,
    score: analysis.score,
    narrative: analysis.narrative,
    template: state.template,
    imageBlob: blob,
    sampleId: photo?.sampleId,
    extraRaisedCents: existing?.extraRaisedCents ?? (sponsorMatched ? 2500 : 0),
    sponsorMatched,
  });
  patch({ draftCampaignId: id, notice: "Page saved on this device." });
  location.hash = `#/c/${id}`;
}

function slug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "pawtrait";
}
