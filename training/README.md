# Training

The browser demo does not train anything. The shipped appeal model is documented in [docs/model_card.md](../docs/model_card.md). These scripts remain the scaffold for a later notebook. Do not scrape PetFinder.my.

`src/model/features.ts` is the definition of the eight measurements the demo actually uses. There is no second implementation here. Before a notebook refits `public/models/appeal-v0.json`, score the same pixels with the TypeScript extractor and check that the notebook matches it. The browser first draws the photo so the long edge is 1400 pixels, then the extractor area-resizes that to 160. A notebook that area-resizes the original file straight to 160 will not match exactly.

## What to run

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r training/requirements.txt
python training/export_onnx.py
python training/smoke_test.py
python training/train_baseline.py
```

`export_onnx.py` rewrites `public/models/appeal-linear-v0.onnx` from `public/models/appeal-v0.json`. The graph is the same formula the page uses: `100 * sum(w * f * m) / sum(w * m)`.

`smoke_test.py` loads that ONNX file and checks it against the formula. No images.

`train_baseline.py` looks for `--train path/to/train.csv`. Without the file it says so and runs the smoke check. With the file it fits a flags-only linear model and prints holdout RMSE and Spearman next to a mean baseline. It does not write into `public/models`.

`train_cnn.py` needs PyTorch and torchvision, which are not required for the demo and are not installed by `requirements.txt`. Without them it exits after a short message. The default does not download ImageNet weights. `--pretrained` is opt-in and those weights must not be committed. `--export-only` writes `training/out/appeal-image.onnx` so the contract can be inspected. That folder is gitignored.

## Image model the page loads

`public/models/appeal-image.onnx` is shipped. It is under 25 MiB. The page loads it on the first score and keeps a Cache API copy for later visits.

| Name | Type | Shape | Meaning |
| --- | --- | --- | --- |
| `image` (input) | float32 | `[1, 3, 224, 224]` | Stretch (do not letterbox) to 224, then ImageNet mean `[0.485, 0.456, 0.406]` and std `[0.229, 0.224, 0.225]` |
| `score` (output) | float32 | `[1]` or `[1, 1]` | Pawpularity-style score in **0–100**, not 0–1 |
| `flags` | float32 | `[1, 12]` | Probabilities the page turns into tips |

Flag order, matching the Pawpularity columns: Subject Focus, Eyes, Face, Near, Action, Accessory, Group, Collage, Human, Occlusion, Info, Blur.

If that file is absent, or it is HTML, or it is larger than 25 MiB, the page keeps the classical head. Crop suggestions stay classical either way.

## What was reported

The 5-fold numbers for the shipped network are in [docs/model_card.md](../docs/model_card.md): RMSE 19.23 against 20.59 for predicting the mean, R² about 0.13. Species splits were not done, because Pawpularity has no species labels. Do not replace those figures with numbers that were not computed on the competition files.
