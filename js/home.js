import { h } from "./dom.js";
import { hasAnswers, state } from "./state.js";

export function loadedDisclosure() {
  const { disclosure, versions } = state.data.guides;
  const [first, ...rest] = disclosure.replace(/\{(\w+)\}/g, (_, k) => versions[k] ?? "").split(/(?<=eligibility decisions\.) /);
  return h("aside", { class: "disclosure", "aria-label": "Disclosure" }, h("strong", {}, first), rest.length ? ` ${rest.join(" ")}` : "");
}

export function homePage() {
  return [
    h("h1", {}, "See what a lender may question about a condo project"),
    h("p", { class: "lead" }, "Answer questions from the condo questionnaire, budget and insurance. The tool compares your answers with the Fannie Mae and Freddie Mac condo guidelines, points out possible red flags, and lists what a lender may ask for."),
    h("p", {}, h("a", { class: "button", href: "#questions" }, hasAnswers() ? "Continue the questions" : "Start the questions"), " ", h("a", { class: "button quiet", href: "#documents" }, "Add documents first")),
    h("h2", {}, "Helpful to have"),
    h("ul", {},
      h("li", {}, "The completed condo questionnaire, such as Form 1076"),
      h("li", {}, "The HOA's current budget, and its reserve study if there is one"),
      h("li", {}, "The master insurance policy, plus flood coverage if it's in a flood zone")),
    h("p", {}, "If you don't have an answer, choose Don't know. The results will show what's missing."),
    h("h2", {}, "Your answers stay on your device"),
    h("p", {}, "Nothing you enter or add is saved or sent anywhere. Closing or reloading this page erases it. Please don't enter borrower names, loan numbers or other personal details."),
    loadedDisclosure(),
  ];
}
