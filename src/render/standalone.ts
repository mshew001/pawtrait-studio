import { formatUSD, splitGift } from "../money";
import { petName, rescuerName, type PetDetails } from "../pet";
import type { SamplePhoto } from "../samples";
import { escapeHtml } from "../safeguards";

export function standaloneHtml(input: {
  pet: PetDetails;
  score: number;
  narrative: string;
  imageDataUrl: string;
  sample?: SamplePhoto;
}): string {
  const pet = input.pet;
  const gift = splitGift(2500);
  const credit = input.sample
    ? `Photograph by ${escapeHtml(input.sample.photographer)}, ${escapeHtml(input.sample.license)}. ${escapeHtml(input.sample.changes)} Source: ${escapeHtml(input.sample.sourceUrl)}.`
    : "The photograph was added by the person who exported this file. Pawtrait Studio did not upload it.";
  const story = escapeHtml(pet.story.trim() || "No story was added.");
  const goal = pet.goal > 0 ? `Goal ${formatUSD(Math.round(pet.goal) * 100)}.` : "Adoption listing.";
  const receiptText = JSON.stringify(
    `Simulated receipt. $25 was not charged. ${formatUSD(gift.rescuerCents)} would be assigned to ${rescuerName(pet)}, and ${formatUSD(gift.petfinderCents)} to PetFinder.my. Nothing left this file.`,
  ).replace(/</g, "\\u003c");
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(petName(pet))} · Pawtrait Studio</title>
<style>
  body { margin: 0; background: #f3eee6; color: #1c1916; font: 18px/1.5 Georgia, serif; }
  main { max-width: 760px; margin: 0 auto; padding: 28px 20px 64px; }
  img { width: 100%; height: auto; display: block; }
  .flag { display: inline-block; background: #145c40; color: #f4efe6; font: 600 13px/1 Outfit, sans-serif; letter-spacing: .04em; text-transform: uppercase; padding: 6px 8px; }
  h1 { font-size: 48px; line-height: 1.05; margin: 16px 0 8px; }
  .meta { color: #5c564c; font: 16px/1.4 "Avenir Next", sans-serif; }
  .ask { color: #145c40; font: 600 20px/1.3 "Avenir Next", sans-serif; }
  button { font: 600 16px/1 "Avenir Next", sans-serif; background: #145c40; color: #f4efe6; border: 0; min-height: 44px; padding: 0 16px; margin: 8px 8px 0 0; cursor: pointer; }
  .note { font: 14px/1.45 "Avenir Next", sans-serif; color: #5c564c; }
  #receipt { margin-top: 16px; padding: 12px 14px; background: #fffdf8; border: 1px solid #d9d0c3; }
</style>
</head>
<body>
<main>
  <p class="flag">Simulated page · no payment is sent</p>
  <img src="${input.imageDataUrl}" alt="${escapeHtml(petName(pet))}">
  <h1>${escapeHtml(petName(pet))}</h1>
  <p class="meta">${escapeHtml(pet.species)}${pet.age.trim() ? ` · ${escapeHtml(pet.age.trim())}` : ""}${pet.city.trim() ? ` · ${escapeHtml(pet.city.trim())}` : ""} · photo score ${Math.round(input.score)}</p>
  <p>${story}</p>
  <p class="ask">${escapeHtml(pet.need)}. ${escapeHtml(goal)} With ${escapeHtml(rescuerName(pet))}.</p>
  <p class="note">${escapeHtml(input.narrative)}</p>
  <p>A simulated $25 gift assigns ${formatUSD(gift.rescuerCents)} to ${escapeHtml(rescuerName(pet))} and ${formatUSD(gift.petfinderCents)} to PetFinder.my after an estimated card fee of ${formatUSD(gift.feeCents)}.</p>
  <button type="button" id="gift">Simulate a $25 gift</button>
  <div id="receipt" hidden></div>
  <p class="note">${credit} This file does not contact a server. Pawtrait Studio is not PetFinder.my.</p>
</main>
<script>
  document.getElementById("gift").addEventListener("click", function () {
    var box = document.getElementById("receipt");
    box.hidden = false;
    box.textContent = ${receiptText};
  });
</script>
</body>
</html>`;
}
