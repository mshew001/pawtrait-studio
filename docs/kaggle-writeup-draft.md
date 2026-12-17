# Pawtrait Studio — draft writeup

**DRAFT. Not submitted.** This file is CC BY 4.0. It is under 1,500 words so it can be edited into the hackathon form. Replace the sample URL and any measured numbers before submitting. Do not add scores that were not computed on the Pawpularity files.

## What it is

Pawtrait Studio is a page for the person holding the camera: a foster, a rescuer, or an owner. They add a photo. The page scores how ready that photo is to ask for a home or a gift, says which measurement is weak, and builds a card and a short page. A simulated $4 pass applies a crop and a few light corrections and unlocks more layouts. Most of that fee, after an estimated card charge, is assigned to the rescuer named on the page. A slice is assigned to PetFinder.my.

The live page does not ask anyone to sign in. Photos are scored in the browser. Nothing is uploaded, and the checkout does not contact a payment network.

## Why this, and not a breed classifier

PetFinder.my already showed, in the Pawpularity competition, that a photo's composition predicts how far a listing travels. The useful product is not another leaderboard model sitting on a server. It is a tool a rescuer can open on a phone, before they post, that tells them to move closer, turn on a light, or take the picture again. The card is the thing they can actually share. The fee is the part that can fund the group, if a real processor is attached later.

## The score

The number on the page comes from an EfficientNet-B0 trained on the 9,912 PetFinder Pawpularity photos. Five-fold cross-validation RMSE is 19.23, against 20.59 for predicting the mean. Pearson correlation is 0.385, Spearman is 0.323, and R² is about 0.13. That is a weak signal. The page calls it a relative photo-appeal guide and adds tips from the model’s composition flags. It does not call the number a forecast of clicks, adoptions, or gifts. The fold table is in `docs/model_card.md`.

The network runs in the browser. Input is a 224×224 RGB image with ImageNet normalization. Outputs are a score in 0–100 and 12 flag probabilities. The file is 15.3 MiB. It downloads on the first score and is cached after that. No photo is uploaded.

The crop box and the factor bars are still classical: sharpness, exposure, contrast, colorfulness, subject size, centering, a dark-pair eye check, and background clutter. They are labeled as on-page measurements, not as an explanation of the network. If the appeal model does not start, the page says so and uses the classical formula instead.

The subject box is frequency-tuned saliency (Achanta et al., CVPR 2009) with a second pass into nearby fur. It is not a detector. On the sample photos it follows the animal, and the ear tips of a close portrait can still sit just outside the line.

## How good the model is

The comparison that matters is already in the model card: the network beats predicting the mean by about 1.36 RMSE, and metadata flags barely beat the mean at all. Predictions shrink toward the mean (predicted standard deviation 10.91, against 20.59 for the labels). Photos with a true score of 90 or more have an RMSE of 48.17. The best epoch was picked on the same fold it is scored on, so the fold numbers are slightly optimistic. The exported file is one forward pass, whose out-of-fold RMSE is 19.30 rather than the 19.23 flip-TTA figure. Species splits were not done, because Pawpularity has no species labels. The competition images are not in this repository.

## Money and cost

The pass is $4. Using the public 2.9% + $0.30 card shape, the fee is $0.42. Of the rest, 70% is assigned to the named rescuer, 20% to PetFinder.my, and 10% to operations. A gift is different money: the donor is helping the animal, so 90% of the remainder goes to the rescuer and 10% to PetFinder.my. A fictional sponsor match is labeled as fiction.

Hosting is a static site. Inference is the visitor's CPU. The operating cost we can defend is about zero, plus a labeled bandwidth counterfactual if a CDN billed the first download. Cloudflare Pages' free plan (documented November 28, 2026) allows files up to 25 MiB. The appeal model is 15.3 MiB and the WASM runtime is about 12.7 MB, so both fit. The Cost page lets a judge move the conversion assumptions and see them called assumptions.

## What is still open

The $4 price and the split are demo choices, not a PetFinder.my decision. A production charge should be in MYR through a processor the organization already trusts. The error numbers above are the cross-validation figures from the model card, not a promise about a new photo. The demo has to stay on a public URL without a login through the judging window.

## Tools

The application, the classical pipeline, the small ONNX export, the tests, and this draft were written with Cursor’s Grok 4.7 cloud agent. The appeal model was trained separately and added as an ONNX file. No competition images were downloaded into this repo. Sample photos are from Wikimedia Commons, with licenses in the README. The agent did not scrape PetFinder.my.
