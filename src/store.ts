import type { Split } from "./money";
import { emptyPet, type PetDetails } from "./pet";
import { emptyFixes, type Fixes, type TemplateId } from "./templates";

export interface PhotoItem {
  id: string;
  label: string;
  blobUrl: string;
  width: number;
  height: number;
  sampleId?: string;
}

export interface Receipt {
  id: string;
  at: number;
  kind: "pass" | "gift" | "sponsor";
  amountCents: number;
  split: Split;
  rescuer: string;
  campaignId?: string;
  note: string;
}

export interface AppState {
  photos: PhotoItem[];
  activePhotoId: string | null;
  busy: boolean;
  busyLabel: string;
  notice: string;
  error: string;
  pet: PetDetails;
  fixes: Fixes;
  template: TemplateId;
  premium: boolean;
  receipts: Receipt[];
  sponsorMatched: string[];
  formGeneration: number;
  draftCampaignId: string;
}

const KEY = "pawtrait.v1";

const state: AppState = {
  photos: [],
  activePhotoId: null,
  busy: false,
  busyLabel: "",
  notice: "",
  error: "",
  pet: emptyPet(),
  fixes: emptyFixes(),
  template: "classic",
  premium: false,
  receipts: [],
  sponsorMatched: [],
  formGeneration: 0,
  draftCampaignId: "",
};

const listeners = new Set<() => void>();

export function getState(): AppState {
  return state;
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function notify(): void {
  for (const listener of listeners) listener();
}

export function patch(partial: Partial<AppState>): void {
  Object.assign(state, partial);
  notify();
}

export function loadPersisted(): void {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return;
    const saved = JSON.parse(raw) as Partial<AppState>;
    if (typeof saved.premium === "boolean") state.premium = saved.premium;
    if (Array.isArray(saved.receipts)) state.receipts = saved.receipts.slice(0, 40);
    if (Array.isArray(saved.sponsorMatched)) state.sponsorMatched = saved.sponsorMatched.slice(0, 40);
    if (saved.pet && typeof saved.pet === "object") state.pet = { ...emptyPet(), ...saved.pet };
    if (saved.template === "classic" || saved.template === "bold" || saved.template === "kennel" || saved.template === "poster") {
      state.template = state.premium || saved.template === "classic" ? saved.template : "classic";
    }
  } catch {
    localStorage.removeItem(KEY);
  }
}

export function persist(): void {
  const payload = {
    premium: state.premium,
    receipts: state.receipts.slice(0, 40),
    sponsorMatched: state.sponsorMatched,
    pet: state.pet,
    template: state.template,
  };
  localStorage.setItem(KEY, JSON.stringify(payload));
}

export function resetDevice(): void {
  localStorage.removeItem(KEY);
  state.premium = false;
  state.receipts = [];
  state.sponsorMatched = [];
  state.fixes = emptyFixes();
  state.template = "classic";
  notify();
}

export function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `id-${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 10)}`;
}
