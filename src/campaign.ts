import type { PetDetails } from "./pet";
import type { TemplateId } from "./templates";

export interface SavedCampaign {
  id: string;
  created: number;
  pet: PetDetails;
  score: number;
  narrative: string;
  template: TemplateId;
  imageBlob: Blob;
  sampleId?: string;
  extraRaisedCents: number;
  sponsorMatched: boolean;
}

const DB_NAME = "pawtrait";
const STORE = "campaigns";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveCampaign(campaign: SavedCampaign): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(campaign);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function loadCampaign(id: string): Promise<SavedCampaign | null> {
  const db = await openDb();
  const result = await new Promise<SavedCampaign | null>((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const request = tx.objectStore(STORE).get(id);
    request.onsuccess = () => resolve((request.result as SavedCampaign | undefined) ?? null);
    request.onerror = () => reject(request.error);
  });
  db.close();
  return result;
}

export async function listCampaigns(): Promise<SavedCampaign[]> {
  const db = await openDb();
  const result = await new Promise<SavedCampaign[]>((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const request = tx.objectStore(STORE).getAll();
    request.onsuccess = () => resolve((request.result as SavedCampaign[]) ?? []);
    request.onerror = () => reject(request.error);
  });
  db.close();
  return result.sort((a, b) => b.created - a.created);
}

export async function updateCampaign(campaign: SavedCampaign): Promise<void> {
  await saveCampaign(campaign);
}

export function deleteCampaignDb(): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(DB_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    request.onblocked = () => resolve();
  });
}
