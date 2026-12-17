/** Simulated money movement. Nothing here contacts a payment network. */

export const PASS_CENTS = 400;

export interface Split {
  amountCents: number;
  feeCents: number;
  rescuerCents: number;
  petfinderCents: number;
  opsCents: number;
}

/** Public list-price shape of a US card charge: 2.9% + 30¢. Not a quote, and not charged. */
export function processingFeeCents(amountCents: number): number {
  if (!Number.isFinite(amountCents) || amountCents <= 0) return 0;
  return Math.round(amountCents * 0.029) + 30;
}

function splitRemainder(amountCents: number, petfinderShare: number, opsShare: number): Split {
  const feeCents = Math.min(amountCents, processingFeeCents(amountCents));
  const rest = Math.max(0, amountCents - feeCents);
  const petfinderCents = Math.round(rest * petfinderShare);
  const opsCents = Math.round(rest * opsShare);
  const rescuerCents = rest - petfinderCents - opsCents;
  return { amountCents, feeCents, rescuerCents, petfinderCents, opsCents };
}

/** Studio Pass: after the fee, 70% rescuer, 20% PetFinder.my, 10% operating reserve. */
export function splitPass(amountCents = PASS_CENTS): Split {
  return splitRemainder(amountCents, 0.2, 0.1);
}

/** Campaign gift: after the fee, 90% rescuer, 10% PetFinder.my. No extra operating slice. */
export function splitGift(amountCents: number): Split {
  return splitRemainder(amountCents, 0.1, 0);
}

export function formatUSD(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(Math.round(cents));
  const dollars = Math.floor(abs / 100);
  const rem = abs % 100;
  return `${sign}$${dollars.toLocaleString("en-US")}.${String(rem).padStart(2, "0")}`;
}

export interface CostInput {
  users: number;
  finishRate: number;
  passRate: number;
  giftRate: number;
  avgGiftCents: number;
  includeSponsor: boolean;
  sponsorCents: number;
  sponsorRate: number;
  assetMegabytes: number;
  cdnDollarsPerGb: number;
}

export interface CostProjection {
  finishers: number;
  passCount: number;
  giftCount: number;
  matchCount: number;
  passGrossCents: number;
  giftGrossCents: number;
  matchGrossCents: number;
  grossCents: number;
  rescuerCents: number;
  petfinderCents: number;
  opsCents: number;
  feeCents: number;
  hostingDollars: number;
  inferenceDollars: number;
  bandwidthGb: number;
  bandwidthCounterfactualDollars: number;
}

export function projectCosts(input: CostInput): CostProjection {
  const users = Math.max(0, input.users);
  const finishers = users * clamp01(input.finishRate);
  const passCount = finishers * clamp01(input.passRate);
  const giftCount = finishers * clamp01(input.giftRate);
  const matchCount = input.includeSponsor ? passCount * clamp01(input.sponsorRate) : 0;
  const passGrossCents = passCount * PASS_CENTS;
  const giftGrossCents = giftCount * Math.max(0, input.avgGiftCents);
  const matchGrossCents = matchCount * Math.max(0, input.sponsorCents);

  const pass = splitPass(PASS_CENTS);
  const gift = splitGift(Math.max(0, Math.round(input.avgGiftCents)));
  const rescuerCents =
    passCount * pass.rescuerCents + giftCount * gift.rescuerCents + matchGrossCents;
  const petfinderCents = passCount * pass.petfinderCents + giftCount * gift.petfinderCents;
  const opsCents = passCount * pass.opsCents;
  const feeCents = passCount * pass.feeCents + giftCount * gift.feeCents;
  const bandwidthGb = (users * Math.max(0, input.assetMegabytes)) / 1024;
  return {
    finishers,
    passCount,
    giftCount,
    matchCount,
    passGrossCents,
    giftGrossCents,
    matchGrossCents,
    grossCents: passGrossCents + giftGrossCents + matchGrossCents,
    rescuerCents,
    petfinderCents,
    opsCents,
    feeCents,
    hostingDollars: 0,
    inferenceDollars: 0,
    bandwidthGb,
    bandwidthCounterfactualDollars: bandwidthGb * Math.max(0, input.cdnDollarsPerGb),
  };
}

function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.min(1, Math.max(0, n));
}
