import { loadCampaign, updateCampaign } from "../campaign";
import { formatUSD, splitGift, splitPass, type Split } from "../money";
import { rescuerName } from "../pet";
import { parseHash } from "../router";
import { DEMO_CARD_MESSAGE, demoCardOk, expiryOk, parseExpiry, tooManyReceipts, cleanText } from "../safeguards";
import { getState, newId, patch, persist, type Receipt } from "../store";
import { el } from "../ui";

export function mountCheckout(root: HTMLElement): () => void {
  const route = parseHash(location.hash);
  if (route.name !== "checkout") return () => {};
  const kind = route.kind;
  const amountDollars = kind === "gift" ? (route.amountDollars ?? 25) : 4;
  const amountCents = amountDollars * 100;
  const split = kind === "gift" ? splitGift(amountCents) : splitPass(amountCents);
  let rescuer = getState().pet.rescuer.trim() || "the rescuer you name";
  const box = el("div");
  root.append(box);

  const renderForm = () => {
    const name = field("Name on card", "text");
    const number = field("Card number", "text");
    const expiry = field("Expiry", "text");
    const cvc = field("CVC", "text");
    number.input.maxLength = 23;
    number.input.inputMode = "numeric";
    number.input.autocomplete = "off";
    expiry.input.placeholder = "MM/YY";
    expiry.input.autocomplete = "off";
    cvc.input.maxLength = 4;
    cvc.input.inputMode = "numeric";
    cvc.input.autocomplete = "off";
    const error = el("p", { class: "form-error", role: "alert" });
    const fill = el("button", { type: "button", class: "btn secondary" }, ["Fill the test card"]);
    fill.addEventListener("click", () => {
      name.input.value = "Test Donor";
      number.input.value = "4242 4242 4242 4242";
      expiry.input.value = "12/30";
      cvc.input.value = "123";
      error.textContent = "";
    });
    const pay = el("button", { type: "button", class: "btn" }, [`Complete simulated ${formatUSD(amountCents)} payment`]);
    pay.addEventListener("click", () => {
      void submit({
        name: name.input.value,
        number: number.input.value,
        expiry: expiry.input.value,
        cvc: cvc.input.value,
        error,
        kind,
        amountCents,
        split,
        campaignId: route.campaignId,
        rescuer,
        clear: () => {
          name.input.value = "";
          number.input.value = "";
          expiry.input.value = "";
          cvc.input.value = "";
        },
        clearNumber: () => {
          number.input.value = "";
        },
        done: (receipt) => renderReceipt(box, receipt),
      });
    });
    box.replaceChildren(
      el("article", { class: "page-narrow checkout" }, [
        el("p", { class: "flag" }, ["Simulated checkout · no payment processor is contacted"]),
        el("h1", { id: "view-title" }, [kind === "gift" ? "Simulate a gift" : "Studio Pass"]),
        el("p", { class: "lede" }, [
          kind === "gift"
            ? `A simulated gift of ${formatUSD(amountCents)} for ${rescuer}.`
            : "A simulated $4 pass. It unlocks fixes, the other card layouts, and the poster on this browser.",
        ]),
        el("ul", { class: "split-list" }, [
          el("li", {}, [`Rescuer ${formatUSD(split.rescuerCents)}`]),
          el("li", {}, [`PetFinder.my ${formatUSD(split.petfinderCents)}`]),
          el("li", {}, [`Operations ${formatUSD(split.opsCents)}`]),
          el("li", {}, [`Estimated fee ${formatUSD(split.feeCents)}`]),
        ]),
        el("p", { class: "fine" }, [
          "This checkout is a demo only. Use the test card 4242 4242 4242 4242. Any other number is refused and is not stored.",
        ]),
        name.label,
        number.label,
        expiry.label,
        cvc.label,
        error,
        el("div", { class: "actions" }, [fill, pay]),
      ]),
    );
  };

  if (route.campaignId && kind === "gift") {
    void loadCampaign(route.campaignId).then((campaign) => {
      if (campaign) rescuer = rescuerName(campaign.pet);
      renderForm();
    });
  } else {
    renderForm();
  }
  return () => {};
}

function renderReceipt(box: HTMLElement, receipt: Receipt): void {
  box.replaceChildren(
    el("article", { class: "page-narrow" }, [
      el("p", { class: "flag" }, ["Simulated receipt"]),
      el("h1", {}, [formatUSD(receipt.amountCents)]),
      el("p", {}, [receipt.note]),
      el("ul", { class: "split-list" }, [
        el("li", {}, [`Rescuer ${formatUSD(receipt.split.rescuerCents)}`]),
        el("li", {}, [`PetFinder.my ${formatUSD(receipt.split.petfinderCents)}`]),
        el("li", {}, [`Operations ${formatUSD(receipt.split.opsCents)}`]),
        el("li", {}, [`Estimated fee ${formatUSD(receipt.split.feeCents)}`]),
      ]),
      el("p", { class: "fine" }, ["Nothing was charged. The receipt is stored only in this browser."]),
      el("a", { class: "btn", href: receipt.campaignId ? `#/c/${receipt.campaignId}` : "#/studio" }, [
        receipt.campaignId ? "Back to the page" : "Back to the studio",
      ]),
    ]),
  );
}

async function submit(input: {
  name: string;
  number: string;
  expiry: string;
  cvc: string;
  error: HTMLElement;
  kind: "pass" | "gift";
  amountCents: number;
  split: Split;
  campaignId?: string;
  rescuer: string;
  clear: () => void;
  clearNumber: () => void;
  done: (receipt: Receipt) => void;
}): Promise<void> {
  if (!demoCardOk(input.number)) {
    input.clearNumber();
    input.error.textContent = DEMO_CARD_MESSAGE;
    return;
  }
  const timestamps = getState().receipts.filter((item) => item.kind !== "sponsor").map((item) => item.at);
  if (tooManyReceipts(timestamps)) {
    input.error.textContent = "This demo stops after several checkouts in an hour. A live charge would be blocked on the server.";
    return;
  }
  const expiry = parseExpiry(input.expiry);
  if (cleanText(input.name, 40).length < 2) {
    input.error.textContent = "Add a name. It stays on this device only if you complete the simulated payment, and the card number does not.";
    return;
  }
  if (!expiry || !expiryOk(expiry.month, expiry.year)) {
    input.error.textContent = "Use an expiry in the future, like 12/30.";
    return;
  }
  if (!/^\d{3,4}$/.test(input.cvc.trim())) {
    input.error.textContent = "Use a 3-digit test CVC, such as 123.";
    return;
  }
  input.clear();
  const receipt: Receipt = {
    id: newId(),
    at: Date.now(),
    kind: input.kind,
    amountCents: input.amountCents,
    split: input.split,
    rescuer: input.rescuer,
    campaignId: input.campaignId,
    note:
      input.kind === "pass"
        ? `Simulated Studio Pass for ${input.rescuer}.`
        : `Simulated gift for ${input.rescuer}.`,
  };
  const receipts = [receipt, ...getState().receipts].slice(0, 40);
  patch({ receipts, premium: input.kind === "pass" ? true : getState().premium });
  if (input.kind === "pass") await maybeSponsor(input.campaignId, input.rescuer);
  if (input.kind === "gift" && input.campaignId) {
    const campaign = await loadCampaign(input.campaignId);
    if (campaign) {
      campaign.extraRaisedCents += input.split.rescuerCents;
      await updateCampaign(campaign);
    }
  }
  persist();
  input.done(receipt);
}

async function maybeSponsor(campaignId: string | undefined, rescuer: string): Promise<void> {
  const id = campaignId || getState().draftCampaignId;
  if (!id || getState().sponsorMatched.includes(id)) return;
  const receipt: Receipt = {
    id: newId(),
    at: Date.now(),
    kind: "sponsor",
    amountCents: 2500,
    split: { amountCents: 2500, feeCents: 0, rescuerCents: 2500, petfinderCents: 0, opsCents: 0 },
    rescuer,
    campaignId: id,
    note: "Simulated $25 match from Northwind Pet Supply, a fictional shop.",
  };
  patch({
    receipts: [receipt, ...getState().receipts].slice(0, 40),
    sponsorMatched: [...getState().sponsorMatched, id],
  });
  const campaign = await loadCampaign(id).catch(() => null);
  if (campaign && !campaign.sponsorMatched) {
    campaign.sponsorMatched = true;
    campaign.extraRaisedCents += 2500;
    await updateCampaign(campaign);
  }
}

function field(label: string, type: string): { label: HTMLLabelElement; input: HTMLInputElement } {
  const input = document.createElement("input");
  input.type = type;
  input.autocomplete = "off";
  const id = `pay-${label.toLowerCase().replace(/[^a-z]+/g, "-")}`;
  input.id = id;
  const wrap = el("label", { for: id }, [label, input]);
  return { label: wrap, input };
}
