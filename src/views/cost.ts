import { formatUSD, projectCosts, type CostProjection } from "../money";
import { el } from "../ui";

const ASSET_MB = 29;

export function mountCost(root: HTMLElement): () => void {
  const users = slider("Active users in a month", 100, 5000, 1000, 50);
  const finish = slider("Share who finish a card", 10, 80, 45, 1);
  const pass = slider("Share of those who buy a pass", 1, 30, 12, 1);
  const gift = slider("Share of finishers who receive one gift", 0, 30, 8, 1);
  const avg = slider("Average gift, USD", 10, 100, 25, 5);
  const sponsor = el("input", { type: "checkbox", id: "include-sponsor" });
  sponsor.checked = false;
  const out = el("div", { class: "calc-out" });

  const paint = () => {
    const projection = projectCosts({
      users: users.value,
      finishRate: finish.value / 100,
      passRate: pass.value / 100,
      giftRate: gift.value / 100,
      avgGiftCents: avg.value * 100,
      includeSponsor: sponsor.checked,
      sponsorCents: 2500,
      sponsorRate: 0.5,
      assetMegabytes: ASSET_MB,
      cdnDollarsPerGb: 0.08,
    });
    renderProjection(out, projection);
  };
  for (const control of [users.input, finish.input, pass.input, gift.input, avg.input, sponsor]) {
    control.addEventListener("input", paint);
  }

  root.append(
    el("article", { class: "page-narrow" }, [
      el("p", { class: "eyebrow" }, ["Operating cost"]),
      el("h1", { id: "view-title" }, ["What 1,000 users cost to serve"]),
      el("p", { class: "lede" }, [
        "Hosting is a static site. Inference runs in the visitor’s browser. The run cost we can defend today is about zero, plus a bandwidth counterfactual if the files were on a paid CDN.",
      ]),
      el("div", { class: "calc" }, [
        users.node,
        finish.node,
        pass.node,
        gift.node,
        avg.node,
        el("label", { class: "check", for: "include-sponsor" }, [
          sponsor,
          " Include a fictional $25 sponsor match on half of pass purchases",
        ]),
      ]),
      out,
      el("h2", {}, ["What is measured, and what is assumed"]),
      el("ul", {}, [
        el("li", {}, [
          "Cloudflare Pages free plan, documented as of November 28, 2026: $0, 500 builds a month, 20,000 files, 25 MiB per file. The current production deployment is kept. The appeal model is 15.3 MiB and the runtime wasm is about 12.7 MB. Both stay under that per-file cap.",
        ]),
        el("li", {}, [
          `A first scored visit is about ${ASSET_MB} MB: a 12.7 MB WASM runtime, the 16 MB appeal model, the page, the script, and the fonts. The appeal model is cached in this browser, so a later visit does not download it again. At a public CDN list price of $0.08 per GB, that is the counterfactual below. It is not a bill.`,
        ]),
        el("li", {}, [
          "The conversion rates are planning assumptions. They are not measured on this demo and they are not a forecast. Replace them with a play-test or with the notebook before a writeup treats them as evidence.",
        ]),
        el("li", {}, [
          "The card fee uses the long-standing public shape of 2.9% + 30¢. It is not a quote from a processor.",
        ]),
      ]),
    ]),
  );
  paint();
  return () => {};
}

function renderProjection(out: HTMLElement, projection: CostProjection): void {
  const mission = projection.rescuerCents + projection.petfinderCents;
  out.replaceChildren(
    el("div", { class: "stat-grid" }, [
      stat("Run cost", "$0"),
      stat("Inference", "$0"),
      stat("Bandwidth, if a CDN billed it", `$${projection.bandwidthCounterfactualDollars.toFixed(2)}`),
      stat("Gross simulated funds", formatUSD(Math.round(projection.grossCents))),
      stat("To rescuers", formatUSD(Math.round(projection.rescuerCents))),
      stat("To PetFinder.my", formatUSD(Math.round(projection.petfinderCents))),
      stat("Operating reserve", formatUSD(Math.round(projection.opsCents))),
      stat("Estimated fees", formatUSD(Math.round(projection.feeCents))),
    ]),
    el("p", {}, [
      `${Math.round(projection.passCount)} passes and ${Math.round(projection.giftCount)} gifts. Mission share (rescuer + PetFinder.my) is ${formatUSD(Math.round(mission))}. Hosting and inference stay at $0 beside that.`,
    ]),
    el("p", { class: "fine" }, [
      `${projection.bandwidthGb.toFixed(2)} GB of first-visit transfer at the assumed CDN price. A $20 paid host would be covered by five Studio Passes before any gift.`,
    ]),
  );
}

function stat(label: string, value: string): HTMLElement {
  return el("div", { class: "stat" }, [el("span", {}, [label]), el("strong", {}, [value])]);
}

function slider(label: string, min: number, max: number, start: number, step: number): {
  node: HTMLElement;
  input: HTMLInputElement;
  value: number;
} {
  const input = el("input", { type: "range", min: String(min), max: String(max), step: String(step), value: String(start) });
  const readout = el("span", { class: "readout" }, [String(start)]);
  const holder = {
    node: el("label", { class: "slider" }, [el("span", {}, [label]), readout, input]),
    input,
    value: start,
  };
  input.addEventListener("input", () => {
    readout.textContent = input.value;
    holder.value = Number(input.value);
  });
  return holder;
}
