import { listCampaigns, loadCampaign, type SavedCampaign } from "../campaign";
import { formatUSD, splitGift } from "../money";
import { petName, rescuerName } from "../pet";
import { standaloneHtml } from "../render/standalone";
import { parseHash } from "../router";
import { sampleById } from "../samples";
import { el } from "../ui";

export function mountCampaign(root: HTMLElement): () => void {
  const route = parseHash(location.hash);
  const host = el("div");
  root.append(host);
  const id = route.name === "campaign" ? route.id : undefined;
  if (!id) {
    void listCampaigns()
      .then((campaigns) => {
        host.append(
          el("article", { class: "page-narrow" }, [
            el("h1", { id: "view-title" }, ["Pages on this device"]),
            el("p", {}, ["A saved page stays in this browser. Download the one-file version if you want to send it."]),
            campaigns.length
              ? el(
                  "ul",
                  {},
                  campaigns.map((campaign) =>
                    el("li", {}, [el("a", { href: `#/c/${campaign.id}` }, [petName(campaign.pet)])]),
                  ),
                )
              : el("p", {}, ["None yet. Score a photo, then save a page."]),
            el("a", { class: "btn", href: "#/studio" }, ["Back to the studio"]),
          ]),
        );
      })
      .catch(() => {
        host.append(el("p", {}, ["This browser blocked local saving."]));
      });
    return () => {};
  }
  void loadCampaign(id)
    .then((campaign) => {
      if (!campaign) {
        host.append(el("p", {}, ["That page is not saved on this device."]));
        return;
      }
      host.append(renderCampaign(campaign));
    })
    .catch(() => host.append(el("p", {}, ["This browser blocked local saving."])));
  return () => {
    for (const image of host.querySelectorAll("img")) {
      if (image.src.startsWith("blob:")) URL.revokeObjectURL(image.src);
    }
  };
}

function renderCampaign(campaign: SavedCampaign): HTMLElement {
  const url = URL.createObjectURL(campaign.imageBlob);
  const sample = sampleById(campaign.sampleId);
  const raised = Math.round(campaign.pet.raised * 100) + campaign.extraRaisedCents;
  const goal = Math.round(campaign.pet.goal * 100);
  const progress = goal > 0 ? Math.min(100, Math.round((raised / goal) * 100)) : 0;
  const gift = (dollars: number) => {
    location.hash = `#/checkout?kind=gift&amount=${dollars}&campaign=${campaign.id}`;
  };
  const download = el("button", { type: "button", class: "btn secondary" }, ["Download a one-file page"]);
  download.addEventListener("click", () => {
    const reader = new FileReader();
    reader.onload = () => {
      const html = standaloneHtml({
        pet: campaign.pet,
        score: campaign.score,
        narrative: campaign.narrative,
        imageDataUrl: String(reader.result),
        sample,
      });
      const blob = new Blob([html], { type: "text/html" });
      const href = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = href;
      link.download = `${petName(campaign.pet).toLowerCase().replace(/[^a-z0-9]+/g, "-")}.html`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(href), 1500);
    };
    reader.readAsDataURL(campaign.imageBlob);
  });
  return el("article", { class: "campaign" }, [
    el("img", { src: url, alt: petName(campaign.pet) }),
    el("div", { class: "campaign-copy" }, [
      el("p", { class: "flag" }, ["Simulated campaign · gifts are not charged"]),
      el("h1", { id: "view-title" }, [petName(campaign.pet)]),
      el("p", { class: "meta" }, [
        `${campaign.pet.species}${campaign.pet.age ? ` · ${campaign.pet.age}` : ""}${campaign.pet.city ? ` · ${campaign.pet.city}` : ""} · score ${Math.round(campaign.score)}`,
      ]),
      el("p", {}, [campaign.pet.story || "No story was added."]),
      el("p", { class: "ask" }, [`${campaign.pet.need} · with ${rescuerName(campaign.pet)}`]),
      goal > 0
        ? el("div", {}, [
            el("p", {}, [`${formatUSD(raised)} of ${formatUSD(goal)} (${progress}%). Simulated.`]),
            el("div", { class: "track" }, [el("span", { style: `width:${progress}%` })]),
          ])
        : el("p", {}, ["Looking for a home."]),
      campaign.sponsorMatched
        ? el("p", { class: "fine" }, ["Includes a simulated $25 match from Northwind Pet Supply, a fictional shop."])
        : el("p", { class: "fine" }, ["A Studio Pass on a saved page adds one simulated $25 sponsor match."]),
      el("div", { class: "actions" }, [
        giftButton("$10", () => gift(10)),
        giftButton("$25", () => gift(25)),
        giftButton("$50", () => gift(50)),
        download,
      ]),
      el("p", { class: "fine" }, [
        `A $25 gift would assign ${formatUSD(splitGift(2500).rescuerCents)} to the rescuer and ${formatUSD(splitGift(2500).petfinderCents)} to PetFinder.my after the estimated fee.`,
      ]),
      sample
        ? el("p", { class: "fine" }, [
            `Photo: ${sample.photographer}, ${sample.license}. The listing text is fictional.`,
          ])
        : el("p", { class: "fine" }, ["This photo was added in the browser and was not uploaded."]),
      el("p", {}, [campaign.narrative]),
    ]),
  ]);
}

function giftButton(label: string, onClick: () => void): HTMLButtonElement {
  const node = el("button", { type: "button", class: "btn" }, [label]);
  node.addEventListener("click", onClick);
  return node;
}
