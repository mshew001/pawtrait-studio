import { formatUSD, splitPass } from "../money";
import { SAMPLES, sampleUrl } from "../samples";
import { loadSamples } from "../session";
import { el } from "../ui";

export function mountHome(root: HTMLElement): () => void {
  const split = splitPass();
  const grid = el("div", { class: "sample-grid" });
  for (const sample of SAMPLES) {
    const card = el("button", { type: "button", class: "sample-card" }, [
      el("img", { src: sampleUrl(sample), alt: "" }),
      el("span", { class: "sample-title" }, [sample.title]),
      el("span", { class: "fine" }, [`${sample.photographer} · ${sample.license}`]),
    ]);
    card.addEventListener("click", () => {
      location.hash = "#/studio";
      void loadSamples([sample.id]);
    });
    grid.append(card);
  }
  const compare = el("button", { type: "button", class: "btn secondary" }, ["Score all four samples"]);
  compare.addEventListener("click", () => {
    location.hash = "#/studio";
    void loadSamples(SAMPLES.map((sample) => sample.id));
  });
  const upload = el("a", { class: "btn", href: "#/studio" }, ["Open the studio"]);

  root.append(
    el("section", { class: "hero" }, [
      el("div", { class: "hero-copy" }, [
        el("p", { class: "eyebrow" }, ["For shelters, rescuers, and the people who photograph them"]),
        el("h1", { id: "view-title" }, ["Make the photo do the asking."]),
        el("p", { class: "lede" }, [
          "Upload a picture of a dog or cat. Pawtrait scores it on this device with a model trained on PetFinder Pawpularity photos, suggests a fix from the model’s flags, and builds a card and a page. A $4 Studio Pass, simulated, applies the fixes and opens more layouts.",
        ]),
        el("div", { class: "actions" }, [upload, compare]),
      ]),
      el("aside", { class: "money-strip" }, [
        el("p", { class: "eyebrow" }, ["Where a Studio Pass goes"]),
        el("p", { class: "money-figure" }, [formatUSD(split.amountCents)]),
        el("ul", {}, [
          el("li", {}, [`${formatUSD(split.rescuerCents)} to the rescuer you name`]),
          el("li", {}, [`${formatUSD(split.petfinderCents)} to PetFinder.my`]),
          el("li", {}, [`${formatUSD(split.opsCents)} operating reserve`]),
          el("li", {}, [`${formatUSD(split.feeCents)} estimated card fee`]),
        ]),
        el("p", { class: "fine" }, [
          "Simulated. No card is charged. Pawtrait Studio is an independent hackathon demo, not PetFinder.my.",
        ]),
      ]),
    ]),
    el("section", { class: "steps" }, [
      step("1", "Score", "A 0–100 appeal guide, with flag tips and the on-page measurements."),
      step("2", "Fix", "A crop, a light change, or a plain request to retake the picture."),
      step("3", "Share", "A card, a poster, and a page that shows where a gift would go."),
    ]),
    el("section", {}, [
      el("h2", {}, ["Try a known photograph"]),
      el("p", { class: "fine" }, [
        "These are openly licensed pictures, not real listings. Names and stories attached to them are fictional.",
      ]),
      grid,
    ]),
  );
  return () => {};
}

function step(index: string, title: string, body: string): HTMLElement {
  return el("article", { class: "step" }, [
    el("span", { class: "step-index" }, [index]),
    el("h2", {}, [title]),
    el("p", {}, [body]),
  ]);
}
