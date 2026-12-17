export const MAX_BYTES = 8 * 1024 * 1024;
export const MAX_PIXELS = 20_000_000;
export const MAX_EDGE = 8000;
export const MAX_FILES = 4;

export class UserFacingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserFacingError";
  }
}

export type ImageKind = "jpeg" | "png" | "webp";

export function sniffImage(buf: Uint8Array): ImageKind | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpeg";
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return "png";
  }
  if (
    buf.length >= 12 &&
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return "webp";
  }
  return null;
}

export function isHeicName(name: string, mime: string): boolean {
  return /heic|heif/i.test(mime) || /\.hei[cf]$/i.test(name);
}

export async function readHeader(file: Blob, bytes = 16): Promise<Uint8Array> {
  const buf = await file.slice(0, bytes).arrayBuffer();
  return new Uint8Array(buf);
}

export function validateDecodedSize(width: number, height: number): void {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 64 || height < 64) {
    throw new UserFacingError("That picture is smaller than 64 pixels on a side. Use a larger photo.");
  }
  if (width > MAX_EDGE || height > MAX_EDGE || width * height > MAX_PIXELS) {
    throw new UserFacingError(
      "That picture is too large to score in the browser. Resize it under 20 megapixels and try again.",
    );
  }
}

export async function assertAcceptedFile(file: File): Promise<ImageKind> {
  if (isHeicName(file.name, file.type)) {
    throw new UserFacingError(
      "HEIC isn’t supported in this browser. Export a JPEG and try again. The file was not uploaded.",
    );
  }
  if (file.size <= 0) {
    throw new UserFacingError("That file is empty.");
  }
  if (file.size > MAX_BYTES) {
    throw new UserFacingError("That file is over 8 MB. Export a smaller JPEG and try again. It was not uploaded.");
  }
  const kind = sniffImage(await readHeader(file));
  if (!kind) {
    throw new UserFacingError(
      "Use a JPEG, PNG, or WebP photo. Other files are refused, and nothing is uploaded.",
    );
  }
  return kind;
}

export function cleanText(value: string, max: number, allowNewlines = false): string {
  const stripped = allowNewlines
    ? value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    : value.replace(/[\u0000-\u001F\u007F]/g, "");
  return stripped.slice(0, max);
}

export function displayFileName(name: string): string {
  const base = name.split(/[/\\]/).pop() ?? "photo";
  return cleanText(base, 80);
}

/** The only card number the simulated checkout accepts. It is a published test number. */
const DEMO_CARD_DIGITS = "4242424242424242";

export const DEMO_CARD_MESSAGE = "This checkout is a demo only. Use the test card.";

/** True only for the published test card. The value is not stored or reported. */
export function demoCardOk(value: string): boolean {
  const digits = value.replace(/\D/g, "");
  return digits === DEMO_CARD_DIGITS;
}

export function luhnOk(num: string): boolean {
  const digits = num.replace(/\D/g, "");
  if (!/^\d{13,19}$/.test(digits)) return false;
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = digits.charCodeAt(i) - 48;
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

export function expiryOk(month: number, year: number, now = new Date()): boolean {
  if (!Number.isInteger(month) || month < 1 || month > 12) return false;
  if (!Number.isInteger(year) || year < 2000 || year > 2100) return false;
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  if (year > currentYear) return true;
  if (year < currentYear) return false;
  return month >= currentMonth;
}

export function parseExpiry(value: string): { month: number; year: number } | null {
  const match = value.trim().match(/^(\d{1,2})\s*\/\s*(\d{2}|\d{4})$/);
  if (!match) return null;
  const month = Number(match[1]);
  const rawYear = Number(match[2]);
  const year = rawYear < 100 ? 2000 + rawYear : rawYear;
  return { month, year };
}

export function tooManyReceipts(
  timestamps: number[],
  now = Date.now(),
  limit = 8,
  windowMs = 60 * 60 * 1000,
): boolean {
  return timestamps.filter((t) => now - t < windowMs && now - t >= 0).length >= limit;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function safeCampaignId(value: string | null | undefined): string | null {
  if (!value) return null;
  return /^[a-zA-Z0-9-]{8,40}$/.test(value) ? value : null;
}
