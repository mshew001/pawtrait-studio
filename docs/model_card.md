# Pawtrait Studio: photo-appeal model card

PetFinder.my – AI Fur Good entry by Mike John (Minda Shewangizaw). Updated Dec 16, 2026, ~5:30 PM ET.
Training kernel (private): https://www.kaggle.com/code/mindash/pawtrait-appeal-model-train (version 2, Tesla T4, finished COMPLETE after 102.0 min of script runtime).

## Intended use
The model scores how appealing a pet photo is, from 0 to 100, and predicts 12 photo-composition flags. Pawtrait Studio runs it in the browser with onnxruntime-web. The score is a rough estimate of the PetFinder Pawpularity label. It is **not** a prediction of clicks, adoptions or donations (see Limitations).

## Data
- **PetFinder Pawpularity Contest** training set: 9,912 pet photos, all RGB. The most common size is 720x960 (3,527 photos). There are 12 binary metadata flags and a Pawpularity score from 1 to 100. There are no exact duplicate files (MD5 check).
- Target: mean 38.04, std 20.59, median 33, skew 1.17. 2.91% of photos score 100, 3.99% score 90 or more, and 3.73% score below 10.
- Flag correlations with the score are all very weak. The largest in magnitude is Blur at -0.024; Group is +0.016 and Accessory +0.013. Every other flag is within ±0.01.
- **PetFinder Adoption Prediction**, image side, light EDA only:
  - 14,993 training profiles and 58,311 training images. 14,652 profiles have at least one photo, averaging 3.98 photos each.
  - The correlation between photo count and AdoptionSpeed is -0.023.
  - Mean AdoptionSpeed by photo count: 0 photos 3.11, 1 photo 2.60, 2 photos 2.52, 3 photos 2.49, 4 photos 2.46, 5 photos 2.42, 6 or more photos 2.49.
- **Access:** both starter datasets are bundled inside the AI Fur Good competition data, mounted at `/kaggle/input/competitions/petfinder-ai-fur-good/`. The older competition pages still show as not accepted on this account, but that doesn't block anything.
- **License:** competition data is for non-commercial use and can't be redistributed. No raw data is stored in this folder. `oof_predictions.csv` holds only Ids, labels, folds and predictions, with no images.

## Method
- **Model:** timm `efficientnet_b0` (default pretrained tag `ra_in1k`), with global average pooling, dropout 0.2, a score head (sigmoid × 100) and a 12-way flag head.
- **Loss:** BCE on score/100, plus 0.2 × BCE-with-logits on the flags.
- **Optimiser:** AdamW, lr 3e-4, OneCycle schedule, batch size 32, 10 epochs, mixed precision.
- **Augmentation:** RandomResizedCrop to 224 (scale 0.7–1.0), horizontal flip, and ColorJitter.
- **Validation:** 5-fold stratified CV on 10 quantile bins of the target, seed 42. For each fold, the epoch with the best validation RMSE (with flip TTA) was kept.
- **Caveat on selection:** the best epoch was picked on the same fold it is scored on. That makes the per-fold numbers slightly optimistic.
- **Exported model:** the best single fold model, **fold 0** (best epoch 2). Also exported: a full-data model trained for 2 epochs (the median of the folds' best epochs). It has no held-out estimate of its own; the CV figures are the estimate for this recipe.

## Results: 5-fold CV RMSE (lower is better)

| Model | Fold 0 | Fold 1 | Fold 2 | Fold 3 | Fold 4 | Mean of folds | OOF RMSE |
|---|---|---|---|---|---|---|---|
| Mean predictor | 20.2916 | 20.9130 | 20.4340 | 20.6572 | 20.6544 | 20.5901 | 20.5912 |
| Metadata flags only, Ridge | 20.2883 | 20.9066 | 20.4020 | 20.6594 | 20.7082 | 20.5929 | 20.5941 |
| Metadata flags only, HistGradientBoosting | 20.3069 | 20.9661 | 20.4533 | 20.6950 | 20.8088 | 20.6460 | 20.6474 |
| Classical image features (53), Ridge | 20.2130 | 20.8901 | 20.4457 | 20.5769 | 20.6181 | 20.5488 | 20.5500 |
| Classical image features, HistGradientBoosting | 20.8235 | 21.2302 | 20.8830 | 21.1204 | 21.1929 | 21.0500 | 21.0507 |
| Classical features + flags, HistGradientBoosting | 20.8179 | 21.1721 | 20.7508 | 21.0150 | 21.1523 | 20.9816 | 20.9823 |
| **EfficientNet-B0, image only, flip TTA** | **18.7878** | **19.5383** | **19.1752** | **19.3250** | **19.3369** | **19.2326** | **19.2343** |
| EfficientNet-B0, no TTA | 18.8266 | 19.6725 | 19.2067 | 19.3936 | 19.3671 | 19.2933 | 19.2953 |

The CNN uses only the image, so it can score a new upload. The flags-only baselines need the metadata flags, which a user's upload doesn't have.

Other out-of-fold figures for the CNN:
- Pearson correlation with the target: 0.385. Spearman: 0.323. R²: 0.127.
- Predictions range from 12.84 to 98.81, with std 10.91, against a target std of 20.59. The model regresses toward the mean.
- RMSE on photos with an actual score of 90 or more: 48.17. On photos below 90: 17.00.
- Calibration by predicted-score decile (mean predicted → mean actual):

| Decile | Mean predicted | Mean actual |
|---|---|---|
| 0 | 22.41 | 29.39 |
| 1 | 27.50 | 31.13 |
| 2 | 30.44 | 32.79 |
| 3 | 32.96 | 34.16 |
| 4 | 35.34 | 35.60 |
| 5 | 37.73 | 36.46 |
| 6 | 40.36 | 38.71 |
| 7 | 43.51 | 39.92 |
| 8 | 47.95 | 45.02 |
| 9 | 60.83 | 57.27 |

Flag-head out-of-fold ROC AUC:

| Flag | AUC |
|---|---|
| Subject Focus | 0.641 |
| Eyes | 0.818 |
| Face | 0.846 |
| Near | 0.919 |
| Action | 0.599 |
| Accessory | 0.703 |
| Group | 0.865 |
| Collage | 0.951 |
| Human | 0.940 |
| Occlusion | 0.920 |
| Info | 0.847 |
| Blur | 0.741 |

## Honest read on how predictive Pawpularity is
- The CNN improves on the mean predictor by only about 1.36 RMSE (20.59 → 19.23), and explains about 13% of the variance.
- The metadata flags and simple image statistics barely beat the mean at all. The best of them is classical Ridge at 20.55.
- Pawpularity is noisy and driven by things outside the photo. Treat the score as a weak, relative signal, useful for ranking a user's own photos or suggesting fixes. Don't present it as a forecast of engagement.
- Low predicted scores tend to be too low and high ones too high compared with actual averages (see the calibration table).
- The rare very high scores (90 or more) are badly under-predicted.

## Export and verification
| File | Size | Notes |
|---|---|---|
| `pawtrait_appeal_fp32.onnx` | 16,082,416 bytes (15.34 MiB) | **Recommended.** Fold 0, fp32 |
| `appeal-image.onnx` | 16,082,392 bytes (15.34 MiB) | Same model with outputs renamed to `score` and `flags` for the app contract. Outputs identical (max diff 0) |
| `pawtrait_appeal_fp16.onnx` | 8,099,198 bytes (7.72 MiB) | fp16 weights, fp32 I/O |
| `pawtrait_appeal_fulldata_fp32.onnx` | 16,082,416 bytes (15.34 MiB) | Full-data model, 2 epochs |

All files are under the 25 MiB limit.

ONNX vs PyTorch:
- **On Kaggle**, 300 real validation photos from fold 0, batch size 1:
  - fp32: max abs diff 4.2e-5 on the score and 1.9e-6 on the flags.
  - fp16: max abs diff 0.141 on the score.
- **On the box**, 64 random inputs, CPU, torch 2.16 vs onnxruntime 1.32:
  - fold-0 fp32: max abs diff 1.1e-5 on the score and 4.8e-7 on the flags.
  - full-data fp32: max abs diff 1.5e-4.
  - fp16: max abs diff 0.020.
- CPU timing on Kaggle: about 10.1 ms per image at batch size 1.

## I/O spec
**Input** `image`: float32, shape [N, 3, 224, 224], NCHW, RGB.
1. Convert to RGB.
2. Stretch-resize to 224×224 (the training and validation code uses `Resize((224, 224))`; no letterboxing). Training used torchvision's default bilinear resize; the verification used PIL bilinear.
3. Scale pixels to 0–1.
4. Normalise: subtract [0.485, 0.456, 0.406] and divide by [0.229, 0.224, 0.225].

**Outputs:**
- `appeal_score`: float32 [N, 1], on a 0–100 scale (sigmoid × 100).
- `flag_probs`: float32 [N, 12], sigmoid probabilities in the order Subject Focus, Eyes, Face, Near, Action, Accessory, Group, Collage, Human, Occlusion, Info, Blur.

Opset 17. The batch dimension is dynamic.

**App contract** (`docs/model-contract.md` in the app repo): it expects input `image` [1,3,224,224] with the same preprocessing, output `score` [1] or [1,1] on 0–100, and optional `flags` [1,12] in the same order. Shapes, preprocessing and flag order match. The output **names differ** (`appeal_score`/`flag_probs` vs `score`/`flags`). Use `appeal-image.onnx`, which has the contract names, as `public/models/appeal-image.onnx`, or make the app accept both names.

## Licenses
- Backbone: timm `efficientnet_b0.ra_in1k` pretrained weights. timm's pretrained config lists the license as **apache-2.0**, and the Hugging Face model card for timm/efficientnet_b0.ra_in1k is tagged apache-2.0. The timm library itself is Apache-2.0.
- Training data: PetFinder competition data, non-commercial, "Subject to Competition Rules".

## Limitations
- Trained only on PetFinder.my listing photos from around 2021. Phone photos, unusual crops, non-pet images and other species mixes may behave differently. There is no out-of-distribution check yet.
- The flag outputs are auxiliary predictions. The app's factor bars are classical measurements, not explanations of the network.
- Species, breed and lighting breakdowns were not done, because Pawpularity has no such labels.
- Validation picks the best epoch on its own fold, which is slightly optimistic.
- The fold models were validated with flip TTA. The exported ONNX is a single forward pass, whose OOF RMSE is 19.295.

## Files
- `pawtrait_appeal_train.py` / `.ipynb`: the training source as run.
- `kaggle_kernel_source/`: the source pulled back from the kernel.
- `summary.json`, `cv_table.json`, `eda.json`, `eda_plots.png`, `oof_predictions.csv`, `local_verification.json`, `pawtrait-appeal-model-train.log`.
- `fold*_best.pt`, `full_data.pt`: PyTorch checkpoints.
- Kernel slugs: `mindash/pawtrait-appeal-model-train` (training) and `mindash/pawtrait-eda-data-check` (data-path probe). Both are private.
