// The first page: what the tool does, and the place to add documents.
import { h } from "./dom.js";
import { documentsPanel } from "./documents.js";
import { state } from "./state.js";

export function loadedDisclosure() {
  const { disclosure, versions } = state.data.guides;
  const [first, ...rest] = disclosure.replace(/\{(\w+)\}/g, (_, k) => versions[k] ?? "").split(/(?<=eligibility decisions\.) /);
  return h("aside", { class: "disclosure", "aria-label": "Disclosure" }, h("strong", {}, first), rest.length ? ` ${rest.join(" ")}` : "");
}

export function homePage() {
  return [
    h("h1", {}, "See what a lender may question about a condo project"),
    h("p", { class: "lead" }, "Add the condo documents you have. The tool compares them with the Fannie Mae and Freddie Mac condo guidelines, points out possible red flags, and lists what a lender may ask for."),
    documentsPanel(),
    h("h2", {}, "What it can read"),
    h("ul", {},
      h("li", {}, "Condo questionnaire. Form 1076 works best"),
      h("li", {}, "HOA budget"),
      h("li", {}, "Reserve study"),
      h("li", {}, "Master insurance and flood policies")),
    h("p", {}, "It reviews only what you add. It can't read scans, photos or handwriting."),
    h("h2", {}, "Your documents stay on your device"),
    h("p", {}, "Nothing is saved or sent anywhere. Closing or reloading this page erases it."),
    loadedDisclosure(),
  ];
}
