import { petName, rescuerName, type PetDetails } from "../pet";
import type { SamplePhoto } from "../samples";
import { templateInfo, type TemplateId } from "../templates";

export interface CardInput {
  photo: CanvasImageSource;
  photoWidth: number;
  photoHeight: number;
  pet: PetDetails;
  score: number;
  template: TemplateId;
  sample?: SamplePhoto;
}

export async function drawCard(canvas: HTMLCanvasElement, input: CardInput): Promise<void> {
  const spec = templateInfo(input.template);
  canvas.width = spec.width;
  canvas.height = spec.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  await Promise.race([
    Promise.all([document.fonts.load("700 72px Fraunces"), document.fonts.load("500 28px Outfit")]).catch(
      () => undefined,
    ),
    new Promise((resolve) => setTimeout(resolve, 1200)),
  ]);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  if (input.template === "bold") drawBold(ctx, input);
  else if (input.template === "kennel") drawKennel(ctx, input);
  else if (input.template === "poster") drawPoster(ctx, input);
  else drawClassic(ctx, input);
}

export function downloadCanvas(canvas: HTMLCanvasElement, filename: string): void {
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  }, "image/png");
}

export function canvasJpegBlob(canvas: HTMLCanvasElement, quality = 0.86): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Could not encode the photo."))), "image/jpeg", quality);
  });
}

function drawClassic(ctx: CanvasRenderingContext2D, input: CardInput): void {
  const { width, height } = ctx.canvas;
  ctx.fillStyle = "#f4efe6";
  ctx.fillRect(0, 0, width, height);
  drawCover(ctx, input, 56, 56, width - 112, 860);
  scoreTab(ctx, 72, 72, input.score);
  ctx.fillStyle = "#1c1916";
  ctx.font = "700 78px Fraunces, Georgia, serif";
  ctx.fillText(petName(input.pet), 64, 1020, width - 128);
  ctx.font = "500 30px Outfit, sans-serif";
  ctx.fillStyle = "#5c564c";
  ctx.fillText(metaLine(input.pet), 64, 1076, width - 128);
  ctx.fillStyle = "#145c40";
  ctx.font = "600 34px Outfit, sans-serif";
  ctx.fillText(askLine(input.pet), 64, 1164, width - 128);
  ctx.font = "500 26px Outfit, sans-serif";
  ctx.fillStyle = "#1c1916";
  ctx.fillText(withRescuer(input.pet), 64, 1220, width - 128);
  footerCredit(ctx, input, height - 48);
}

function drawBold(ctx: CanvasRenderingContext2D, input: CardInput): void {
  const { width, height } = ctx.canvas;
  drawCover(ctx, input, 0, 0, width, height);
  const gradient = ctx.createLinearGradient(0, height * 0.45, 0, height);
  gradient.addColorStop(0, "rgba(18, 14, 10, 0)");
  gradient.addColorStop(1, "rgba(18, 14, 10, 0.82)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
  scoreTab(ctx, 48, 48, input.score);
  ctx.fillStyle = "#f7f3ec";
  ctx.font = "700 84px Fraunces, Georgia, serif";
  ctx.fillText(petName(input.pet), 56, height - 250, width - 112);
  ctx.font = "500 30px Outfit, sans-serif";
  ctx.fillText(metaLine(input.pet), 56, height - 190, width - 112);
  ctx.font = "600 34px Outfit, sans-serif";
  ctx.fillText(askLine(input.pet), 56, height - 120, width - 112);
  ctx.font = "500 24px Outfit, sans-serif";
  ctx.fillStyle = "rgba(247, 243, 236, 0.85)";
  ctx.fillText(withRescuer(input.pet), 56, height - 70, width - 112);
}

function drawKennel(ctx: CanvasRenderingContext2D, input: CardInput): void {
  const { width, height } = ctx.canvas;
  ctx.fillStyle = "#fffdf8";
  ctx.fillRect(0, 0, width, height);
  drawCover(ctx, input, 0, 0, width, 760);
  scoreTab(ctx, 36, 36, input.score);
  ctx.fillStyle = "#1c1916";
  ctx.font = "700 72px Fraunces, Georgia, serif";
  ctx.fillText(petName(input.pet), 48, 850, width - 96);
  const chipRow = chips(input.pet);
  let x = 48;
  ctx.font = "500 24px Outfit, sans-serif";
  for (const chip of chipRow) {
    const w = ctx.measureText(chip).width + 28;
    roundRect(ctx, x, 900, w, 42, 6);
    ctx.fillStyle = "#e7f0eb";
    ctx.fill();
    ctx.fillStyle = "#145c40";
    ctx.fillText(chip, x + 14, 928);
    x += w + 12;
  }
  const lines = wrap(ctx, input.pet.story || "A short, true note about this animal belongs here.", width - 96, "500 30px Outfit, sans-serif");
  ctx.fillStyle = "#1c1916";
  let textY = 1000;
  for (const line of lines.slice(0, 5)) {
    ctx.fillText(line, 48, textY);
    textY += 42;
  }
  ctx.fillStyle = "#145c40";
  ctx.fillRect(0, height - 120, width, 120);
  ctx.fillStyle = "#f4efe6";
  ctx.font = "600 32px Outfit, sans-serif";
  ctx.fillText(`Talk to ${rescuerName(input.pet)}`, 48, height - 48, width - 96);
}

function drawPoster(ctx: CanvasRenderingContext2D, input: CardInput): void {
  const { width, height } = ctx.canvas;
  ctx.fillStyle = "#f4efe6";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#145c40";
  ctx.fillRect(0, 0, width, 18);
  drawCover(ctx, input, 48, 64, width - 96, 860);
  scoreTab(ctx, 68, 84, input.score);
  ctx.fillStyle = "#1c1916";
  ctx.font = "700 78px Fraunces, Georgia, serif";
  ctx.fillText(petName(input.pet), 56, 1020, width - 112);
  ctx.font = "500 28px Outfit, sans-serif";
  ctx.fillStyle = "#5c564c";
  ctx.fillText(`${metaLine(input.pet)} · ${withRescuer(input.pet)}`, 56, 1072, width - 112);
  ctx.fillStyle = "#145c40";
  ctx.font = "600 34px Outfit, sans-serif";
  ctx.fillText(askLine(input.pet), 56, 1140, width - 112);
  const lines = wrap(
    ctx,
    input.pet.story || "Write a few plain sentences. What happened, what is needed, and how a gift is used.",
    width - 112,
    "500 30px Outfit, sans-serif",
  );
  ctx.fillStyle = "#1c1916";
  let y = 1210;
  for (const line of lines.slice(0, 7)) {
    ctx.fillText(line, 56, y);
    y += 42;
  }
  ctx.font = "500 24px Outfit, sans-serif";
  ctx.fillStyle = "#5c564c";
  const money = `Gifts on this page are assigned to ${rescuerName(input.pet)}. A Studio Pass also sets aside a share for PetFinder.my. This demo does not move real money.`;
  const moneyLines = wrap(ctx, money, width - 112, "500 24px Outfit, sans-serif");
  y = height - 150;
  for (const line of moneyLines.slice(0, 3)) {
    ctx.fillText(line, 56, y);
    y += 32;
  }
  footerCredit(ctx, input, height - 42);
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  input: CardInput,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
): void {
  const scale = Math.max(dw / input.photoWidth, dh / input.photoHeight);
  const sw = dw / scale;
  const sh = dh / scale;
  const sx = (input.photoWidth - sw) / 2;
  const sy = (input.photoHeight - sh) / 2;
  ctx.drawImage(input.photo, sx, sy, sw, sh, dx, dy, dw, dh);
}

function scoreTab(ctx: CanvasRenderingContext2D, x: number, y: number, score: number): void {
  const label = `Score ${Math.round(score)}`;
  ctx.font = "600 26px Outfit, sans-serif";
  const w = ctx.measureText(label).width + 28;
  roundRect(ctx, x, y, w, 44, 6);
  ctx.fillStyle = "#145c40";
  ctx.fill();
  ctx.fillStyle = "#f4efe6";
  ctx.fillText(label, x + 14, y + 30);
}

function footerCredit(ctx: CanvasRenderingContext2D, input: CardInput, y: number): void {
  ctx.font = "500 18px Outfit, sans-serif";
  ctx.fillStyle = "#5c564c";
  const credit = input.sample
    ? `Photo: ${input.sample.photographer} · ${input.sample.license}. Sample story is fictional.`
    : "Pawtrait Studio · photo stays on this device";
  ctx.fillText(credit, 56, y, ctx.canvas.width - 112);
}

function metaLine(pet: PetDetails): string {
  return [pet.species, pet.age.trim(), pet.city.trim()].filter(Boolean).join("  ·  ");
}

function askLine(pet: PetDetails): string {
  if (pet.need === "Adoption" && !(pet.goal > 0)) return "Looking for a home";
  if (pet.goal > 0) return `${pet.need} · goal $${Math.round(pet.goal).toLocaleString("en-US")}`;
  return pet.need;
}

function withRescuer(pet: PetDetails): string {
  return `With ${rescuerName(pet)}`;
}

function chips(pet: PetDetails): string[] {
  return [pet.species, pet.age.trim(), pet.city.trim(), pet.need].filter(Boolean);
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, font: string): string[] {
  ctx.font = font;
  const words = text.replace(/\s+/g, " ").trim().split(" ");
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
