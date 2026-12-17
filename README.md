# Pawtrait Studio

Pawtrait Studio scores a dog or cat photo in the browser, explains the measurements in plain language, suggests a fix, and builds a share card and a page. It is an independent entry for the Kaggle competition [PetFinder.my AI Fur Good](https://www.kaggle.com/competitions/petfinder-ai-fur-good). It is not PetFinder.my, and it does not call or scrape that site.

- Live demo: https://pawtrait-studio.apps.grok.bot
- Training notebook: https://www.kaggle.com/code/mindash/pawtrait-studio-pet-photo-appeal-model
- Competition: https://www.kaggle.com/competitions/petfinder-ai-fur-good

## Model

The score is EfficientNet-B0 (`timm` `ra_in1k`) trained on PetFinder Pawpularity. 5-fold CV RMSE is 19.2326 (OOF 19.2343, R^2 0.127, Pearson 0.385, Spearman 0.323), against 20.59 for a mean predictor and 20.55 for a Ridge baseline on classical image features. The weights are exported as fp32 ONNX at `public/models/appeal-image.onnx` (15.34 MiB, about 10 ms per image on CPU). The file runs client-side in the browser, so server inference cost is $0. The page presents the number as a relative appeal guide with photo tips, not as a forecast of clicks, adoptions, or gifts.

The fold table is in [docs/model_card.md](docs/model_card.md). A copy is served at `/docs/model_card.md` and linked from the Method page. The file is 16,082,392 bytes (sha256 `ea17c64637288f0de36e2f8f4dbf3e35facdd4e8e4f3b348bfb56afd917bca7c`). The page does not download it until a photo is scored, shows "Loading the appeal model...", and stores the bytes in the Cache API (`pawtrait-appeal-ea17c646`) so a later visit does not download them again.

Input `image`, float32, NCHW `[1, 3, 224, 224]`, stretched to 224, ImageNet mean `[0.485, 0.456, 0.406]`, std `[0.229, 0.224, 0.225]`. Output `score`, float32 `[1, 1]`, in 0-100, and `flags`, float32 `[1, 12]`, in Pawpularity column order. Opset 17, dynamic batch. The contract is [docs/model-contract.md](docs/model-contract.md).

Flag tips use the stronger heads (eyes, face, near, blur, occlusion, human, collage, info, group). The crop box and the factor bars stay classical. They are labeled as on-page measurements, not as the network's explanation. If the appeal model does not start, the page says so and falls back to the classical formula below.

This repository does not contain the Pawpularity images, photo ids, labels, or out-of-fold prediction files. The cross-validation numbers above are the published training results. These pages do not recompute that table.

## Money

The $4 Studio Pass and the 70/20/10 split (rescuer / PetFinder.my / operations) are a simulated monetization flow. No real payments are taken, and no payment processor is contacted.

An estimated card fee uses the public list shape of 2.9% + $0.30 ($0.42 on $4). Of the remainder, 70% is assigned to the rescuer named on the page, 20% to PetFinder.my, and 10% to an operating reserve. A gift uses the same fee shape, then 90% of the remainder to the rescuer and 10% to PetFinder.my. A fictional shop, Northwind Pet Supply, matches $25 once per saved campaign after a pass. That shop is not a real company and has no logo.

Simulated checkout accepts only the test card `4242 4242 4242 4242`, any future expiry, and any 3-digit CVC. Any other number is refused with a demo-only message. The number is not stored or logged. A receipt stays in `localStorage` on this device. After several checkouts in an hour the form stops. That limit is local and easy to clear.

Currency is USD so the demo is readable. A production charge should be in MYR. The fee shape is not a processor quote.

The Cost page varies users and conversion. Every rate there is labeled as an assumption. Hosting and inference are $0 in the model we can defend: the site is static, and the model runs on the visitor's device. A bandwidth line uses a public CDN list price of $0.08 per GB as a counterfactual, not a bill. The first scored visit in that line is 29 MB (a 12.7 MB WASM runtime, the 16 MB appeal model, the page, the script, and the fonts), set in `src/views/cost.ts`. The appeal model is cached after that.

## Local setup

```bash
npm ci
npm test
npm run build
npm run dev
```

`npm ci` installs the exact versions in `package-lock.json`. `npm install` is the alternative if you are changing dependencies. `npm test` runs the Vitest suite. `npm run build` typechecks with `tsc --noEmit` and writes `dist/`. `npm run dev` starts the Vite dev server. `npm run preview` serves that build on `127.0.0.1:4173`. There is no account and no password.

The page is a hash router (`#/studio`, `#/flow`, `#/cost`, `#/method`) so any static host can serve it from `/`.

## What a visit does

1. Choose a JPEG, PNG, or WebP, or one of the sample photographs. Up to four photos, 8 MB each, 20 megapixels. HEIC is refused with a message to export a JPEG. The file is checked by its bytes, not only its name.
2. The photo is drawn to a canvas. Nothing is uploaded. There is no inference server.
3. The score, the factor bars, and up to a few suggestions appear. A crop box shows when a tighter frame would help.
4. Edit the listing. Names on the samples are fictional. Download the classic card as a PNG. Save a page in this browser (IndexedDB) or download a single HTML file that does not call a server.
5. The simulated $4 pass, described above, applies photo fixes and opens more card layouts and a poster.

## Architecture

Vite and TypeScript compile a static site. `onnxruntime-web` runs ONNX with WASM in the page, one thread, so the host does not need cross-origin isolation. The WASM file is copied at dev and build time from the npm package into `/ort/`. It is not committed. The appeal model is committed and is 15.34 MiB. The classical head is under 1 KB.

| Piece | Where |
| --- | --- |
| Measurements | `src/model/features.ts` |
| Formula and bands | `src/model/score.ts`, `public/models/appeal-v0.json` |
| ONNX session | `src/model/runtime.ts` |
| Image-model preprocess | `src/model/imageTensor.ts` |
| Suggestions | `src/model/narratives.ts` |
| Fixes, working canvas | `src/photo.ts` |
| Cards | `src/render/card.ts` |
| One-file page | `src/render/standalone.ts` |
| Money | `src/money.ts` |
| File and text limits | `src/safeguards.ts` |
| Saved pages | `src/campaign.ts` (IndexedDB `pawtrait`) |
| Pass, receipts, listing text | `localStorage` key `pawtrait.v1` |

Photos are not written to `localStorage`. Reset on the Money page clears the pass, the receipts, and the saved pages.

## Classical checks

Eight measurements, each in 0-1:

| Feature | Weight | What it is |
| --- | --- | --- |
| Sharpness | 0.22 | Variance of a Laplacian, inside the subject when one is found |
| Exposure | 0.16 | Mean brightness against 0.52, plus a penalty for clipped blacks and whites |
| Contrast | 0.10 | Spread of brightness |
| Color | 0.08 | Hasler and Süsstrunk colorfulness (2003), divided by 58 |
| Subject size | 0.16 | How much of the frame the subject box covers |
| Centering | 0.12 | Distance of that box from the middle |
| Eye contact | 0.10 | A dark pair in the upper part of the box, with a lighter gap between |
| Quiet background | 0.06 | Edges outside the box compared with edges inside it |

`score = 100 * sum(weight * feature * mask) / sum(weight * mask)`. A mask of 0 drops that feature and renormalizes. Eye contact and the background check abstain when they are not confident, instead of dragging the score down with a guess.

The subject box is frequency-tuned saliency (Achanta, Hemami, Estrada, and Süsstrunk, CVPR 2009) blended with contrast against the border and biased toward the center. A second pass adds nearby salient fur, so ears and paws stay with the body instead of only the brightest patch. It is not a pet detector.

The same formula is `public/models/appeal-linear-v0.onnx`. Inputs `features` and `mask`, float32 `[1, 8]`. Output `score`, float32 `[1, 1]`, range 0-100. The studio says `onnxruntime-web` and `classical-linear-v0` when that file ran, and says when it fell back to the formula in the page.

### Replacing the appeal model

Put a new file at `public/models/appeal-image.onnx` (under 25 MiB), change the Cache API name in `src/model/runtime.ts` so browsers drop the old bytes, and rebuild. The contract is in [docs/model-contract.md](docs/model-contract.md).

`training/` holds the classical export, a smoke check, a flags-only baseline, and an optional CNN script. See [training/README.md](training/README.md). The shipped appeal weights are the timm Apache-2.0 checkpoint, fine-tuned on Kaggle. This repository does not contain the Pawpularity images.

### Validation

Shipped checks, in `npm test`:

- A flat field is not sharp and does not invent a subject.
- A centered shape with two dark eyes is found, and the same shape in a corner scores worse on centering.
- A blurred copy loses sharpness. A darkened copy loses exposure.
- The ONNX formula matches the TypeScript formula, including a masked feature and an all-zero mask.
- The $4 pass and a $25 gift split back to the amount paid. The cost projection keeps hosting and inference at $0.

These are directional tests. They are not accuracy.

### Limits

- The box can lock onto a bright object, a textured floor, or only part of the animal. On the sample set the tabby box is the face, the cream dog misses the legs, and the far kitten includes some road.
- Sharpness inside a box can be the background. The ginger sample is sharp partly because the asphalt is sharp.
- The eye check is not a face detector. It can fire on dark fur, a remote, or two spots. When it is unsure it steps out of the score. Closed eyes, a side view, and a small subject are the cases it is meant to skip.
- Color and contrast describe the whole frame.
- A picture that is not a pet still gets a number. This version does not classify species.
- A dark, well-framed photo can still land in a high band, because exposure is only part of the mix.
- Filters do not restore a badly blurred photo. The suggestion then is to take another picture.
- The appeal score is a weak relative guide. It is not a forecast of clicks, adoptions, or gifts. Very high Pawpularity photos (90 or above) were badly under-predicted in cross-validation.
- Scores on the four sample photos are a sanity check. The Method page recomputes them in the browser. They are not the cross-validation result.

## Abuse limits

JPEG, PNG, and WebP only, by magic bytes. GIF, SVG, and HEIC are rejected. Maximum 8 MB, 8,000 pixels on a side, 20 megapixels, four files. Listing text is length-limited and control characters are stripped. Campaign ids are `[A-Za-z0-9-]{8,40}`. Card numbers are not stored. The exported HTML escapes text and does not request anything.

## Licensing

Application code is under the MIT License ([LICENSE](LICENSE)). Documentation in this repository (this file, `docs/`, and `training/*.md`) is licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

| Thing | License |
| --- | --- |
| Application code | MIT (`LICENSE`) |
| Docs, including this file | CC BY 4.0 |
| Fraunces and Outfit (Fontsource) | SIL Open Font License 1.1 |
| onnxruntime-web | MIT |
| Appeal model backbone, timm `efficientnet_b0.ra_in1k` | Apache-2.0 |
| Sample `tabby-blue.jpg` | CC0, AdinaVoicu. [File:Tabby cat with blue eyes-3336579.jpg](https://commons.wikimedia.org/wiki/File:Tabby_cat_with_blue_eyes-3336579.jpg). Scaled. |
| Sample `ginger-far.jpg` | CC BY 4.0, Panpanchik. [File:Ginger kitten.jpg](https://commons.wikimedia.org/wiki/File:Ginger_kitten.jpg). Scaled. |
| Sample `cream-dog.jpg` | CC BY-SA 3.0, Shanmugamp7. [File:Dog 1.jpg](https://commons.wikimedia.org/wiki/File:Dog_1.jpg). Scaled. A card made from this photo stays CC BY-SA 3.0. |
| Sample `sleeping-cat.jpg` | CC BY-SA 3.0, Mith. [File:Black cat with a TV remote.jpg](https://commons.wikimedia.org/wiki/File:Black_cat_with_a_TV_remote.jpg). Scaled. A card made from this photo stays CC BY-SA 3.0. |

The names Miso, Pip, Batu, and Soot, and the rescuer names on those samples, are fictional. They are not listings. Frequency-tuned saliency and the colorfulness measure are published algorithms, used as methods, not as copied code. No Oxford-IIIT Pets images are included. No PetFinder photographs are included. The appeal model's backbone was initialized from timm's Apache-2.0 `ra_in1k` weights and then fine-tuned. Those fine-tuned weights are the ONNX file, not a separate ImageNet checkpoint.

## AI tools

AI coding tools assisted with app scaffolding, UI iteration, and code cleanup. Model training and evaluation were run on Kaggle and verified independently.

## Deploy

`npm run build` produces `dist/`. Upload that folder to a static host. The live demo is already at https://pawtrait-studio.apps.grok.bot. Judges need a public URL with no sign-in, and the demo should stay up through about April 30, 2027. Do not put a password on it. The appeal model is 15.34 MiB and the WASM runtime is about 12.7 MB. Both have to stay under the host's per-file limit of 25 MiB.

Cloudflare Pages free plan, as documented on November 28, 2026: $0, 500 builds a month, one build at a time, 20-minute build timeout, 100 custom domains, 20,000 files, 25 MiB per file. A second static host can serve the same `dist/` files. This repo does not create hosting accounts.

A draft writeup, not a submission, is in [docs/kaggle-writeup-draft.md](docs/kaggle-writeup-draft.md).
