import { deleteCampaignDb } from "../campaign";
import { formatUSD, splitGift, splitPass } from "../money";
import { resetDevice, getState } from "../store";
import { el } from "../ui";

export function mountFlow(root: HTMLElement): () => void {
  const pass = splitPass();
  const gift = splitGift(2500);
  let armed = false;
  const reset = el("button", { type: "button", class: "btn secondary" }, ["Reset this device’s demo"]);
  reset.addEventListener("click", () => {
    if (!armed) {
      armed = true;
      reset.textContent = "Click again to clear the pass, receipts, and saved pages";
      return;
    }
    resetDevice();
    void deleteCampaignDb();
    location.hash = "#/flow";
    location.reload();
  });

  const ledger = el("div", { class: "ledger" });
  const receipts = getState().receipts;
  if (!receipts.length) {
    ledger.append(el("p", {}, ["No simulated receipts on this device yet."]));
  } else {
    for (const receipt of receipts) {
      ledger.append(
        el("article", { class: "receipt" }, [
          el("h3", {}, [`${receipt.note}`]),
          el("p", {}, [
            `${formatUSD(receipt.amountCents)} · ${new Date(receipt.at).toLocaleString()} · ${receipt.rescuer}`,
          ]),
          el("p", { class: "fine" }, [
            `Rescuer ${formatUSD(receipt.split.rescuerCents)} · PetFinder.my ${formatUSD(receipt.split.petfinderCents)} · operations ${formatUSD(receipt.split.opsCents)} · fee ${formatUSD(receipt.split.feeCents)}`,
          ]),
        ]),
      );
    }
  }

  root.append(
    el("article", { class: "page-narrow" }, [
      el("p", { class: "eyebrow" }, ["Money"]),
      el("h1", { id: "view-title" }, ["Who pays, and where it goes"]),
      el("p", { class: "lede" }, [
        "A person pays for a tool they want: a better photo and a page they can share. Visitors to that page can give toward the animal. A fictional sponsor can match the first gift. This demo simulates every one of those payments.",
      ]),
      el("h2", {}, ["Studio Pass, $4"]),
      el("p", {}, [
        "The buyer is a pet owner, foster, or rescuer who wants the crop, the extra layouts, and a poster. After an estimated card fee, 70% of what remains goes to the rescuer named on the page, 20% to PetFinder.my, and 10% to an operating reserve.",
      ]),
      line("Rescuer or shelter", pass.rescuerCents),
      line("PetFinder.my", pass.petfinderCents),
      line("Operating reserve", pass.opsCents),
      line("Estimated card fee, 2.9% + 30¢", pass.feeCents),
      el("h2", {}, ["A gift on the page"]),
      el("p", {}, [
        `A $25 gift is different money. The donor is giving to the animal, not buying the tool. After the same estimated fee, 90% of the remainder goes to the rescuer and 10% to PetFinder.my. On $25 that is ${formatUSD(gift.rescuerCents)} and ${formatUSD(gift.petfinderCents)}, with a fee of ${formatUSD(gift.feeCents)}.`,
      ]),
      el("h2", {}, ["What is simulated"]),
      el("ul", {}, [
        el("li", {}, ["The checkout never contacts a payment network. Only the test card is accepted, and that number is not stored."]),
        el("li", {}, ["Northwind Pet Supply, the $25 match, is a fictional shop. It is not a real sponsor and has no logo."]),
        el("li", {}, ["Receipts live in this browser only. Clearing site data deletes them."]),
        el("li", {}, ["A live version would charge in MYR through a processor PetFinder.my already trusts, and would enforce the rate limit on a server."]),
      ]),
      el("h2", {}, ["Receipts on this device"]),
      ledger,
      reset,
      el("p", { class: "fine" }, [
        "The client-side limit is easy to bypass. It is here to show the rule, not to pretend a static page can police a payment.",
      ]),
    ]),
  );
  return () => {};
}

function line(label: string, cents: number): HTMLElement {
  return el("p", { class: "split-line" }, [
    el("span", {}, [label]),
    el("strong", {}, [formatUSD(cents)]),
  ]);
}
