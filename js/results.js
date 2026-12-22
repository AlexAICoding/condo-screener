// The results page: both agencies side by side, what to ask for, and the answers the results are based on.
import { h } from "./dom.js";
import { AGENCIES, LISTS } from "./engine.js";
import { loadedDisclosure } from "./home.js";
import { forgetDocuments } from "./documents.js";
import { field } from "./field.js";
import { answerText, date, mathLines } from "./format.js";
import { clearAll, differences, DONT_KNOW, itemTitle, originOf, progress, setOrigin, shownSections, slots, state, update } from "./state.js";

const FULL_NAME = { Fannie: "Fannie Mae", Freddie: "Freddie Mac" };
const TYPE_LABEL = {
  waived: "Project review may be waived",
  established: "Screened as an established project",
  new: "Screened as a new project",
  unknown: "Project type not known yet",
};
export const OVERALL = {
  clear: "Red flag found",
  potential: "Potential red flag – review",
  needs_info: "Needs more information",
  none: "No red flags found in your answers",
};
const STATUS = { ...OVERALL, none: "No flag", note: "Note", watch: "Watch list" };

export function resultsPage() {
  const before = state.shown;
  state.shown = update();
  if (progress(shownSections().flatMap(slots)).done === 0) {
    return [h("h1", {}, "Results"), h("p", {}, "You haven't answered any questions yet. ", h("a", { href: "#questions" }, "Start the questions")), loadedDisclosure()];
  }
  const page = h("div", { class: "results" });
  draw(page, before ? differences(before, state.shown, OVERALL) : []);
  return page;
}

function draw(page, changes) {
  const { shown } = state;
  const bar = h("div", { class: "rerun", role: "status", hidden: true });
  const edited = () => {
    update();
    bar.hidden = false;
    bar.replaceChildren(h("p", {}, "You changed an answer. The results above still use the old one."),
      h("button", { type: "button", class: "button", onclick: rerun }, "Re-evaluate"));
  };
  const rerun = () => {
    const before = state.shown;
    state.shown = update();
    const list = differences(before, state.shown, OVERALL);
    draw(page, list.length ? list : ["Nothing changed in the results."]);
    page.querySelector(".changes").focus();
    scrollTo(0, 0);
  };
  page.replaceChildren(...[
    h("div", { class: "results-head" },
      h("div", {}, h("h1", {}, "Results"), h("p", { class: "quiet" }, `Screened ${date(shown.today)}`)),
      h("div", { class: "actions" },
        h("button", { type: "button", class: "button", onclick: () => print() }, "Print or save as PDF"),
        h("button", { type: "button", class: "button quiet", onclick: rerun }, "Re-evaluate"),
        h("button", { type: "button", class: "button quiet", onclick: startOver }, "Start over"))),
    changes.length ? h("section", { class: "changes", tabindex: -1, "aria-label": "What changed" }, h("h2", {}, "What changed"), h("ul", {}, changes.map((c) => h("li", {}, c)))) : null,
    loadedDisclosure(),
    state.invalid.size ? h("p", { class: "notice" }, "An entry the tool couldn't read was left out. Look for the red message under that question.") : null,
    h("div", { class: "agencies" }, AGENCIES.map((a) => agencyResult(shown.agencies[a]))),
    h("div", { class: "agencies" }, alwaysTrue(), requests()),
    allChecks(),
    informationUsed(edited),
    bar,
    loadedDisclosure(),
  ].filter(Boolean));
}

function startOver() {
  if (!confirm("Erase every answer and start over?")) return;
  clearAll();
  forgetDocuments();
  location.hash = "#questions";
}

// ---------- Each agency ----------

function agencyResult(r) {
  const only = (s) => r.results.filter((x) => x.status === s);
  const missing = [...new Set(only("needs_info").flatMap((x) => x.missing))];
  const stated = only("needs_info").filter((x) => x.rule?.flag_level === "needs_info" && !x.missing.length);
  const clean = new Set(only("no_flag").map((x) => x.rule.id)).size;
  const group = (title, list, cls) => list.length ? h("section", {}, h("h3", {}, `${title} (${list.length})`), h("ul", { class: "flags" }, list.map((x) => flag(x, cls)))) : null;
  return h("section", { class: "agency" },
    h("h2", {}, FULL_NAME[r.agency]),
    h("p", { class: `level ${r.overall}` }, OVERALL[r.overall]),
    h("p", { class: "type" }, h("strong", {}, TYPE_LABEL[r.type]), r.type === "unknown" ? null : ` (${r.section})`),
    r.type === "new" ? h("div", {}, h("p", {}, "It doesn't appear to meet:"), h("ul", {}, r.reasons.map((x) => h("li", {}, x)))) : null,
    r.type === "waived" ? h("p", {}, `${r.reasons.join(". ")}. Basic checks still run.`) : null,
    group("Red flags", only("clear"), "clear"),
    group("Potential red flags", only("potential"), "potential"),
    group("Needs more information", stated, "needs_info"),
    missing.length ? h("details", { class: "missing", open: missing.length <= 10 },
      h("summary", {}, `Questions that need an answer (${missing.length})`),
      h("ul", {}, missing.map((id) => h("li", {}, questionLink(id))))) : null,
    group("Notes", only("note"), "note"),
    group("Watch list", only("watch"), "watch"),
    h("p", { class: "quiet" }, `${clean} other ${clean === 1 ? "check" : "checks"} found nothing to flag.`));
}

function questionLink(id) {
  const q = state.engine.question.get(id);
  return h("a", { href: `#questions/${encodeURIComponent(q.section)}`, onclick: () => {
    // Runs after the page changes, then jumps to the question.
    addEventListener("hashchange", () => {
      const el = document.getElementById(`q-${id}`) || document.querySelector(`[data-q="${id}"]:not([hidden])`);
      el?.scrollIntoView({ block: "center" });
      el?.focus({ preventScroll: true });
    }, { once: true });
  } }, q.text);
}

function flag({ rule, item, mayApply }, cls) {
  const { shown } = state;
  const own = item === undefined ? null : shown.items[rule.check_each][item];
  const math = mathLines(rule, own?.values || shown.main.values, { ...shown.main.asked, ...own?.asked }, shown.today);
  return h("li", { class: cls },
    h("p", { class: "topic" }, item === undefined ? rule.topic : `${rule.topic} · ${itemTitle(rule.check_each, item)}`),
    h("p", {}, rule.explanation),
    math.length ? h("ul", { class: "math" }, math.map((m) => h("li", {}, m))) : null,
    mayApply ? h("p", { class: "quiet" }, "May not apply if the project review is waived.") : null,
    rule.lender_may_request?.length ? h("div", { class: "ask" }, h("p", {}, "A lender may ask for:"), h("ul", {}, rule.lender_may_request.map((x) => h("li", {}, x))), h("p", { class: "quiet" }, `From: ${rule.request_from.join(", ")}`)) : null,
    h("p", { class: "quiet" }, `Source: ${rule.guide_section}`));
}

// ---------- Shown on every result ----------

function alwaysTrue() {
  return h("section", { class: "agency" }, h("h2", {}, "Keep in mind"),
    state.data.guides.notices.map((n) => h("div", {}, h("h3", {}, n.topic), h("p", {}, n.text))));
}

function requests() {
  const asked = (r) => !r.show_when || state.engine.holds(r.show_when, state.shown.main.values, state.shown.today);
  return h("section", { class: "agency" }, h("h2", {}, "Typically requested"),
    h("p", {}, "Lenders usually ask for these on every project, even when nothing is flagged."),
    h("ul", { class: "requests" }, state.data.requests.filter(asked).map((r) => h("li", {}, h("strong", {}, r.request),
      r.note ? h("p", {}, r.note) : null, h("p", { class: "quiet" }, `From: ${r.request_from.join(", ")}`)))));
}

// ---------- Every check, by topic ----------

function allChecks() {
  const order = ["clear", "potential", "needs_info", "watch", "note", "none"];
  const topics = [...new Set(state.data.rules.map((r) => r.topic))];
  const worst = (agency, topic) => {
    const list = state.shown.agencies[agency].results.filter((x) => x.rule?.topic === topic);
    if (!list.length) return null;
    return order.find((s) => list.some((x) => x.status === s)) || "none";
  };
  const cell = (s) => h("td", { class: s ? `mark ${s}` : "mark" }, s ? STATUS[s] : "Doesn't apply");
  return h("details", { class: "panel" }, h("summary", {}, "Every topic checked"),
    h("div", { class: "scroll" }, h("table", {},
      h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Topic"), AGENCIES.map((a) => h("th", { scope: "col" }, FULL_NAME[a])))),
      h("tbody", {}, topics.map((t) => h("tr", {}, h("th", { scope: "row" }, t), AGENCIES.map((a) => cell(worst(a, t)))))))));
}

// ---------- Information used ----------

function informationUsed(edited) {
  const groups = shownSections().map((s) => ({ name: s.name, rows: slots(s) }));
  return h("section", { class: "panel info" }, h("h2", {}, "Information used"),
    h("p", {}, "The results are based on these answers. If one is wrong, edit it here, then choose Re-evaluate. You can also ", h("a", { href: "#documents" }, "add or replace a document"), "."),
    groups.map((g) => {
      const open = g.rows.some((s) => s.set[s.q.id] === undefined) ? null : "All answered";
      return h("details", {}, h("summary", {}, g.name, h("span", { class: "count" }, open || `${progress(g.rows).done} of ${g.rows.length} answered`)),
        h("div", { class: "scroll" }, h("table", {},
          h("thead", {}, h("tr", {}, ["Question", "Answer", "Where it came from", ""].map((t) => h("th", { scope: "col" }, t || h("span", { class: "hidden-text" }, "Edit"))))),
          h("tbody", {}, g.rows.map((s) => infoRow(s, edited))))));
    }));
}

function infoRow({ q, set, item }, edited) {
  const row = h("tr");
  const kind = q.ask_for_each;
  const title = `${kind ? `${itemTitle(kind, item)} – ` : ""}${q.text}`;
  const fill = () => row.replaceChildren(
    h("th", { scope: "row" }, title),
    h("td", {}, answerText(q, set[q.id])),
    h("td", {}, sourceText(q, set)),
    h("td", { class: "edit" }, h("button", { type: "button", class: "text", "aria-label": `Edit: ${title}`, onclick: open }, "Edit")));
  function open() {
    const start = set[q.id];
    const input = field(q, set, () => {
      const origin = originOf(set, q.id) || {};
      if (start !== undefined && start !== DONT_KNOW && origin.found === undefined && origin.first === undefined && set[q.id] !== start) setOrigin(set, q.id, { ...origin, first: start });
      edited();
    }, item, "edit");
    row.replaceChildren(h("td", { colspan: 4 }, input, h("button", { type: "button", class: "button quiet", onclick: () => { fill(); row.querySelector("button").focus(); } }, "Done")));
    row.querySelector("input:checked, input").focus();
  }
  fill();
  return row;
}

function sourceText(q, set) {
  const value = set[q.id];
  const { found, source, quote, first } = originOf(set, q.id) || {};
  if (found !== undefined) {
    const where = `${source}${quote ? `: “${quote}”` : ""}`;
    return value === found ? `Found in ${where}` : `Edited by you. It was ${answerText(q, found)} in ${where}`;
  }
  if (value === undefined) return "Needs your answer";
  if (first !== undefined && first !== value) return `Edited by you. It was ${answerText(q, first)}`;
  return "Entered by you";
}

// Paper can't open the folded parts, so unfold them before printing and fold them again after.
let folded = [];
addEventListener("beforeprint", () => {
  folded = [...document.querySelectorAll(".results details:not([open])")];
  folded.forEach((d) => { d.open = true; });
});
addEventListener("afterprint", () => folded.forEach((d) => { d.open = false; }));
