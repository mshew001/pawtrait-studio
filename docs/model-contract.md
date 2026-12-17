# Model contract

Documentation in this file is [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

The page tries three scorers, in order.

1. `public/models/appeal-image.onnx`, if the file exists, is under 25 MiB, and is not an HTML error page.
2. `public/models/appeal-linear-v0.onnx`, the shipped classical head.
3. The same formula in TypeScript, if the ONNX runtime does not start.

## Classical head (shipped)

File: `public/models/appeal-linear-v0.onnx`, built by `training/export_onnx.py` from `public/models/appeal-v0.json`.

| Name | Direction | Type | Shape |
| --- | --- | --- | --- |
| `features` | input | float32 | `[1, 8]` |
| `mask` | input | float32 | `[1, 8]` |
| `score` | output | float32 | `[1, 1]` |

Feature order: sharpness, exposure, contrast, color, size, centering, eyes, background. Each feature is in 0–1. Mask is 1 to use a feature and 0 to drop it. The score is `100 * sum(weight * feature * mask) / sum(weight * mask)`, in 0–100. A mask of all zeros returns 0.

To change the weights, edit the JSON, rerun `python training/export_onnx.py`, and rerun `python training/smoke_test.py`. The page reads the JSON for labels and the ONNX file for the number it displays.

## Image model (shipped)

File: `public/models/appeal-image.onnx`, 16,082,392 bytes, sha256 `ea17c64637288f0de36e2f8f4dbf3e35facdd4e8e4f3b348bfb56afd917bca7c`. EfficientNet-B0 from timm `ra_in1k`, Apache-2.0, opset 17, dynamic batch. The card is [model_card.md](model_card.md). Do not commit a file over 25 MiB. Static hosts such as Cloudflare Pages also cap a single file at 25 MiB.

| Name | Direction | Type | Shape |
| --- | --- | --- | --- |
| `image` | input | float32 | `[1, 3, 224, 224]` |
| `score` | output | float32 | `[1]` or `[1, 1]`, **0–100** |
| `flags` | output, optional | float32 | `[1, 12]` |

Preprocess, matching `src/model/imageTensor.ts`: stretch the working image to 224×224 (no letterbox), scale pixels to 0–1, then subtract ImageNet mean `[0.485, 0.456, 0.406]` and divide by `[0.229, 0.224, 0.225]`, NCHW.

Flag order if you emit them: Subject Focus, Eyes, Face, Near, Action, Accessory, Group, Collage, Human, Occlusion, Info, Blur.

When this file is active, the page says the number is a relative photo-appeal guide. The factor bars and the crop box are still the classical measurements. They are not an explanation of the network. Flag tips come from the `flags` output.

## What the number is

The appeal model was trained on the 9,912 PetFinder Pawpularity photos. Five-fold CV RMSE is 19.23, against 20.59 for a predict-the-mean baseline. R² is about 0.13. The page presents that score as a relative guide plus flag-based tips, not as a precise prediction of clicks, adoptions, or gifts.

The classical weights were chosen by hand and checked with directional tests (blur, darkness, an off-center subject). They are the fallback and the crop measurements. A high classical score does not mean the photo will be clicked.
