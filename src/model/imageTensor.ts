/** Preprocessing for appeal-image.onnx. Stretch to 224 and apply ImageNet normalization. */

const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];

export function toNCHW224(rgba: Uint8ClampedArray, width: number, height: number): Float32Array {
  const out = new Float32Array(3 * 224 * 224);
  for (let y = 0; y < 224; y++) {
    const y0 = Math.floor((y * height) / 224);
    const y1 = Math.max(y0 + 1, Math.min(height, Math.ceil(((y + 1) * height) / 224)));
    for (let x = 0; x < 224; x++) {
      const x0 = Math.floor((x * width) / 224);
      const x1 = Math.max(x0 + 1, Math.min(width, Math.ceil(((x + 1) * width) / 224)));
      let r = 0;
      let g = 0;
      let b = 0;
      let n = 0;
      for (let yy = y0; yy < y1; yy++) {
        for (let xx = x0; xx < x1; xx++) {
          const si = (yy * width + xx) * 4;
          r += rgba[si];
          g += rgba[si + 1];
          b += rgba[si + 2];
          n++;
        }
      }
      const denom = n || 1;
      const rgb = [r / denom / 255, g / denom / 255, b / denom / 255];
      const pixel = y * 224 + x;
      for (let c = 0; c < 3; c++) {
        out[c * 224 * 224 + pixel] = (rgb[c] - MEAN[c]) / STD[c];
      }
    }
  }
  return out;
}

export const IMAGENET_MEAN = MEAN;
export const IMAGENET_STD = STD;
export const PAWPULARITY_FLAGS = [
  "Subject Focus",
  "Eyes",
  "Face",
  "Near",
  "Action",
  "Accessory",
  "Group",
  "Collage",
  "Human",
  "Occlusion",
  "Info",
  "Blur",
] as const;
