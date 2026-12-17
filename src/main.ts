import "@fontsource/fraunces/latin-500.css";
import "@fontsource/fraunces/latin-600.css";
import "@fontsource/fraunces/latin-700.css";
import "@fontsource/outfit/latin-400.css";
import "@fontsource/outfit/latin-500.css";
import "@fontsource/outfit/latin-600.css";
import "./style.css";
import { prefetchModel } from "./model/runtime";
import { currentRoute, type Route } from "./router";
import { loadPersisted } from "./store";
import { mountCampaign } from "./views/campaign";
import { mountCheckout } from "./views/checkout";
import { mountCost } from "./views/cost";
import { mountFlow } from "./views/flow";
import { mountHome } from "./views/home";
import { mountMethod } from "./views/method";
import { mountStudio } from "./views/studio";
import { el } from "./ui";

loadPersisted();
prefetchModel();

const viewNode = document.querySelector("#view");
if (!(viewNode instanceof HTMLElement)) throw new Error("Missing #view");
const view: HTMLElement = viewNode;

let cleanup = () => {};

function titleFor(route: Route): string {
  if (route.name === "studio") return "Studio · Pawtrait Studio";
  if (route.name === "flow") return "Money · Pawtrait Studio";
  if (route.name === "cost") return "Cost · Pawtrait Studio";
  if (route.name === "method") return "Method · Pawtrait Studio";
  if (route.name === "checkout") return "Simulated checkout · Pawtrait Studio";
  if (route.name === "campaign") return "Page · Pawtrait Studio";
  if (route.name === "missing") {
    return route.subject === "campaign" ? "Campaign not found · Pawtrait Studio" : "Not found · Pawtrait Studio";
  }
  return "Pawtrait Studio";
}

function render(): void {
  cleanup();
  cleanup = () => {};
  view.replaceChildren();
  const route = currentRoute();
  document.title = titleFor(route);
  for (const link of document.querySelectorAll<HTMLAnchorElement>("nav a")) {
    const href = link.getAttribute("href") ?? "";
    const current =
      (route.name === "home" && href === "#/") ||
      (route.name === "studio" && href === "#/studio") ||
      (route.name === "flow" && href === "#/flow") ||
      (route.name === "cost" && href === "#/cost") ||
      (route.name === "method" && href === "#/method");
    if (current) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  if (route.name === "home") cleanup = mountHome(view);
  else if (route.name === "studio") cleanup = mountStudio(view);
  else if (route.name === "flow") cleanup = mountFlow(view);
  else if (route.name === "cost") cleanup = mountCost(view);
  else if (route.name === "method") cleanup = mountMethod(view);
  else if (route.name === "checkout") cleanup = mountCheckout(view);
  else if (route.name === "campaign") cleanup = mountCampaign(view);
  else if (route.name === "missing" && route.subject === "campaign") {
    view.append(
      el("article", { class: "page-narrow" }, [
        el("h1", { id: "view-title" }, ["Campaign not found"]),
        el("p", {}, ["That link does not open a saved page on this device."]),
        el("a", { class: "btn", href: "#/" }, ["Back home"]),
      ]),
    );
  } else {
    view.append(
      el("article", { class: "page-narrow" }, [
        el("h1", { id: "view-title" }, ["That page is not here"]),
        el("p", {}, ["The link does not match a page in this demo."]),
        el("a", { class: "btn", href: "#/" }, ["Back home"]),
      ]),
    );
  }
  view.focus({ preventScroll: true });
}

window.addEventListener("hashchange", render);
if (!location.hash) location.hash = "#/";
else render();
