import { safeCampaignId } from "./safeguards";

export type Route =
  | { name: "home" }
  | { name: "studio" }
  | { name: "flow" }
  | { name: "cost" }
  | { name: "method" }
  | { name: "campaign"; id?: string }
  | {
      name: "checkout";
      kind: "pass" | "gift";
      amountDollars?: number;
      campaignId?: string;
    }
  | { name: "missing"; subject?: "campaign" };

function decodeSegment(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

export function parseHash(hash: string): Route {
  const stripped = hash.replace(/^#/, "");
  const qIndex = stripped.indexOf("?");
  const pathRaw = (qIndex >= 0 ? stripped.slice(0, qIndex) : stripped).trim();
  const query = qIndex >= 0 ? stripped.slice(qIndex + 1) : "";
  const path = pathRaw === "" ? "/" : pathRaw.startsWith("/") ? pathRaw : `/${pathRaw}`;
  const params = new URLSearchParams(query);

  if (path === "/") return { name: "home" };
  if (path === "/studio") return { name: "studio" };
  if (path === "/flow") return { name: "flow" };
  if (path === "/cost") return { name: "cost" };
  if (path === "/method") return { name: "method" };
  if (path === "/campaign") return { name: "campaign" };
  if (path.startsWith("/c/")) {
    const decoded = decodeSegment(path.slice(3));
    const id = decoded === null ? null : safeCampaignId(decoded);
    return id ? { name: "campaign", id } : { name: "missing", subject: "campaign" };
  }
  if (path === "/checkout") {
    const kind = params.get("kind") === "gift" ? "gift" : "pass";
    const amount = Number(params.get("amount"));
    const campaignId = safeCampaignId(params.get("campaign")) ?? undefined;
    const amountDollars =
      Number.isFinite(amount) && amount >= 5 && amount <= 500 ? Math.round(amount) : undefined;
    return { name: "checkout", kind, amountDollars, campaignId };
  }
  return { name: "missing" };
}

export function currentRoute(): Route {
  return parseHash(location.hash || "#/");
}
