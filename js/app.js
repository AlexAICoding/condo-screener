import { aboutPage } from "./about.js";
import { loadAll } from "./data.js";
import { h } from "./dom.js";
import { documentsPage } from "./documents.js";
import { homePage } from "./home.js";
import { questionsPage } from "./questions.js";
import { resultsPage } from "./results.js";
import { hasAnswers, state, update } from "./state.js";

const main = document.getElementById("main");
start();

async function start() {
  try {
    const { data, engine, problems } = await loadAll();
    if (problems.length) {
      return main.replaceChildren(
        h("h1", {}, "The rules files need fixing"),
        h("p", {}, "The tool won't screen a project until these are fixed."),
        h("ul", {}, problems.map((p) => h("li", {}, p))));
    }
    Object.assign(state, { data, engine });
  } catch (e) {
    return main.replaceChildren(h("h1", {}, "The tool couldn't start"), h("p", { class: "notice" }, e.message));
  }
  const names = [...new Set(state.data.questions.map((q) => q.section))];
  state.sections = names.map((name) => ({ name, questions: state.data.questions.filter((q) => q.section === name) }));
  update();
  addEventListener("hashchange", () => show(true));
  addEventListener("beforeunload", (e) => { if (hasAnswers()) e.preventDefault(); });
  show(false);
}

function show(moveFocus) {
  const [page, part] = location.hash.slice(1).split("/");
  if (page === "main") return;
  const view = { documents: documentsPage, questions: () => questionsPage(decodeURIComponent(part || "")), results: resultsPage, about: aboutPage }[page] || homePage;
  document.querySelectorAll(".top nav a").forEach((a) => {
    if (a.getAttribute("href") === `#${page}`) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  main.replaceChildren(...[view()].flat());
  document.title = view === homePage ? "Condo Screener" : `${main.querySelector("h1")?.textContent || "Results"} – Condo Screener`;
  if (moveFocus) {
    scrollTo(0, 0);
    main.focus({ preventScroll: true });
  }
}
