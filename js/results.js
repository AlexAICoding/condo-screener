// The results page: both agencies side by side, what to ask for, and the answers the results are based on.
import { h } from "./dom.js";
import { AGENCIES } from "./engine.js";
import { loadedDisclosure } from "./home.js";
import { docName, forgetDocuments, readable, stillToCheck } from "./documents.js";
import { field } from "./field.js";
import { answerText, date, mathLines } from "./format.js";
import { clearAll, differences, DONT_KNOW, itemTitle, originOf, quoted, setOrigin, slots, state, update } from "./state.js";

const FULL_NAME = { Fannie: "Fannie Mae", Freddie: "Freddie Mac" };
const TYPE_LABEL = {
  waived: "Project review may be waived",
  established: "Screened as an established project",
  new: "Screened as a new project",
  unknown: "Project type not shown in these documents",
};
export const OVERALL = {
  clear: "Red flag found",
  potential: "Potential red flag – review",
  needs_info: "Needs more information",
  none: "No red flags found in the documents reviewed",
};
const STATUS = { ...OVERALL, none: "No flag", note: "Note", watch: "Watch list", not_checked: "Not checked", partly: "No flag, partly checked" };

export function resultsPage() {
  const before = state.shown;
  state.shown = update();
  if (!readable().length) {
    state.shown = null;
    return [h("h1", {}, "Results"), h("p", {}, state.documents.length ? "No answers were found in the documents you added. " : "You haven't added any documents yet. ", h("a", { href: "#home" }, "Add documents")), loadedDisclosure()];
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
    h("p", { class: "only" }, h("strong", {}, "Screening feedback only. This tool does not provide any eligibility decisions.")),
    changes.length ? h("section", { class: "changes", tabindex: -1, "aria-label": "What changed" }, h("h2", {}, "What changed"), h("ul", {}, changes.map((c) => h("li", {}, c)))) : null,
    documentsReviewed(),
    state.invalid.size ? h("p", { class: "notice" }, "An entry the tool couldn't read was left out. Look for the red message under that question.") : null,
    h("div", { class: "agencies" }, AGENCIES.map((a) => agencyResult(shown.agencies[a]))),
    notFound(edited),
    informationUsed(edited),
    bar,
    notChecked(),
    allChecks(),
    requests(),
    alwaysTrue(),
    loadedDisclosure(),
  ].filter(Boolean));
}

function startOver() {
  if (!confirm("Remove your documents and start over?")) return;
  clearAll();
  forgetDocuments();
  location.hash = "#home";
}

// ---------- Each agency ----------

function agencyResult(r) {
  const only = (s) => r.results.filter((x) => x.status === s);
  const missing = [...new Set(only("needs_info").flatMap((x) => x.missing))];
  const stated = only("needs_info").filter((x) => x.rule?.flag_level === "needs_info" && !x.missing.length);
  const ids = (list) => new Set(list.map((x) => x.rule?.id).filter(Boolean));
  const open = ids([...only("not_checked"), ...only("not_known")]);
  const clean = [...ids(only("no_flag"))].filter((id) => !open.has(id)).length;
  const group = (title, list, cls) => list.length ? h("section", {}, h("h3", {}, `${title} (${list.length})`), h("ul", { class: "flags" }, list.map((x) => flag(x, cls)))) : null;
  return h("section", { class: "agency" },
    h("h2", {}, FULL_NAME[r.agency]),
    h("p", { class: `level ${r.overall}` }, OVERALL[r.overall]),
    h("p", { class: "type" }, h("strong", {}, TYPE_LABEL[r.type]), r.type === "unknown" ? null : ` (${r.section})`),
    r.type === "new" ? h("div", {}, h("p", {}, "It doesn't appear to meet:"), h("ul", {}, r.reasons.map((x) => h("li", {}, x)))) : null,
    r.mayBeWaived ? h("p", { class: "quiet" }, r.mayBeWaived.length === 1
      ? `If this is a ${r.mayBeWaived[0][0].toLowerCase()}${r.mayBeWaived[0].slice(1)}, the project review may be waived. These documents don't show whether it is.`
      : "The project review may be waived for some small projects and detached units. These documents don't show whether this is one.") : null,
    r.type === "waived" ? h("p", {}, `${r.reasons.join(". ")}. Basic checks still run.`) : null,
    group("Red flags", only("clear"), "clear"),
    group("Potential red flags", only("potential"), "potential"),
    group("Needs more information", stated, "needs_info"),
    missing.length ? h("details", { class: "missing", open: missing.length <= 10 },
      h("summary", {}, `Couldn't find or confirm in your documents (${missing.length})`),
      h("ul", {}, missing.map((id) => h("li", {}, missingLink(id))))) : null,
    group("Notes", only("note"), "note"),
    group("Watch list", only("watch"), "watch"),
    h("p", { class: "quiet" }, `${clean} other ${clean === 1 ? "check" : "checks"} found nothing to flag.`),
    h("p", { class: "quiet" }, "This review covers only the documents you added."));
}

// Jumps to the place on this page where the missing answer can be added.
function missingLink(id) {
  const { text } = state.engine.question.get(id);
  return h("button", { type: "button", class: "text", onclick: () => {
    // An answer waiting for the user to pick one is on the Documents page.
    const row = document.querySelector(`tr[data-missing="${id}"]`);
    if (!row) { location.hash = "#home"; return; }
    row.scrollIntoView({ block: "center" });
    row.querySelector("button").focus({ preventScroll: true });
  } }, text);
}

function flag({ rule, item, mayApply, partial }, cls) {
  const { shown } = state;
  const own = item === undefined ? null : shown.items[rule.check_each][item];
  const math = mathLines(rule, own?.values || shown.main.values, { ...shown.main.asked, ...own?.asked }, shown.today);
  const answers = (rule.show_answers || []).filter((id) => shown.main.values[id] !== null && shown.main.asked[id] === "yes").map((id) => answerLine(id, shown.main.values[id]));
  return h("li", { class: cls },
    h("p", { class: "topic" }, item === undefined ? rule.topic : `${rule.topic} · ${itemTitle(rule.check_each, item)}`),
    h("p", {}, partial ? rule.partial_explanation : rule.explanation),
    math.length ? h("ul", { class: "math" }, math.map((m) => h("li", {}, m))) : null,
    answers.length ? h("ul", { class: "math" }, answers.map((a) => h("li", {}, a))) : null,
    mayApply ? h("p", { class: "quiet" }, "May not apply if the project review is waived.") : null,
    rule.lender_may_request?.length ? h("div", { class: "ask" }, h("p", {}, "A lender may ask for:"), h("ul", {}, rule.lender_may_request.map((x) => h("li", {}, x))), h("p", { class: "quiet" }, `From: ${rule.request_from.join(", ")}`)) : null,
    h("p", { class: "quiet" }, `Source: ${rule.guide_section}`));
}

// An answer shown on a flag, such as "Last inspection reported: 2026 (Form 1076, Addendum 1)".
function answerLine(id, value) {
  const q = state.engine.question.get(id);
  const { found, quote, source } = originOf(state.answers, id) || {};
  const where = found === undefined ? "entered by you" : found !== value ? "edited by you" : quote?.startsWith("Form 1076, ") ? quote : source;
  return [`${q.label}: `, h("strong", {}, answerText(q, value)), ` (${where})`];
}

// ---------- Shown on every result ----------

function alwaysTrue() {
  return h("section", { class: "panel" }, h("h2", {}, "Keep in mind"),
    state.data.guides.notices.map((n) => h("div", {}, h("h3", {}, n.topic), h("p", {}, n.text))));
}

function requests() {
  const asked = (r) => !r.show_when || state.engine.holds(r.show_when, state.shown.main.values, state.shown.today);
  return h("details", { class: "panel" }, h("summary", {}, "What lenders typically request"),
    h("p", {}, "This is general information. Lenders usually ask for these on every project, even when nothing is flagged."),
    h("ul", { class: "requests" }, state.data.requests.filter(asked).map((r) => h("li", {}, h("strong", {}, r.request),
      r.note ? h("p", {}, r.note) : null, h("p", { class: "quiet" }, `From: ${r.request_from.join(", ")}`)))));
}

// ---------- Every check, by topic ----------

function allChecks() {
  const order = ["clear", "potential", "needs_info", "watch", "note"];
  const topics = [...new Set(state.data.rules.map((r) => r.topic))];
  const worst = (agency, topic) => {
    const list = state.shown.agencies[agency].results.filter((x) => x.rule?.topic === topic);
    if (!list.length) return null;
    const found = order.find((s) => list.some((x) => x.status === s));
    if (found) return found;
    const open = list.filter((x) => ["not_checked", "not_known"].includes(x.status)).length;
    return !open ? "none" : open === list.length ? "not_checked" : "partly";
  };
  const cell = (s) => h("td", { class: s ? `mark ${s}` : "mark" }, s ? STATUS[s] : "Doesn't apply");
  return h("details", { class: "panel" }, h("summary", {}, "Every topic checked"),
    h("div", { class: "scroll" }, h("table", {},
      h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Topic"), AGENCIES.map((a) => h("th", { scope: "col" }, FULL_NAME[a])))),
      h("tbody", {}, topics.map((t) => h("tr", {}, h("th", { scope: "row" }, t), AGENCIES.map((a) => cell(worst(a, t)))))))));
}

// ---------- Information used ----------

const known = (s) => s.set[s.q.id] !== undefined;
const table = (rows, edited) => h("div", { class: "scroll" }, h("table", {},
  h("thead", {}, h("tr", {}, ["Question", "Answer", "Where it came from", ""].map((t) => h("th", { scope: "col" }, t || h("span", { class: "hidden-text" }, "Edit"))))),
  h("tbody", {}, rows.map((s) => infoRow(s, edited)))));

function informationUsed(edited) {
  const groups = state.sections.map((s) => ({ name: s.name, rows: slots(s).filter(known) })).filter((g) => g.rows.length);
  return h("section", { class: "panel info" }, h("h2", {}, "Information used"),
    h("p", {}, "The results are based on these answers. If one is wrong, edit it here, then choose Re-evaluate."),
    groups.map((g) => h("details", {}, h("summary", {}, g.name, h("span", { class: "count" }, `${g.rows.length} ${g.rows.length === 1 ? "answer" : "answers"}`)), table(g.rows, edited))));
}

// Only what the added documents should have answered. Nothing here has to be filled in.
function notFound(edited) {
  const waiting = stillToCheck();
  const picking = new Set(waiting.map((g) => g.id));
  const rows = state.sections.flatMap(slots).filter((s) => state.scope.has(s.q.id) && !known(s) && !picking.has(s.q.id));
  return h("div", {},
    waiting.length ? h("p", { class: "notice" }, `${waiting.length} ${waiting.length === 1 ? "answer needs" : "answers need"} your check and ${waiting.length === 1 ? "isn't" : "aren't"} used yet. `, h("a", { href: "#home" }, "Check now")) : null,
    rows.length ? h("section", { class: "panel info" }, h("h2", {}, "Couldn't find in your documents"),
      h("p", {}, "This is optional. If you know an answer, add it here, then choose Re-evaluate."), table(rows, edited)) : null);
}

function documentsReviewed() {
  return h("section", { class: "panel reviewed" }, h("h2", {}, "Documents reviewed"),
    h("ul", {}, state.documents.map((d) => h("li", {}, h("strong", {}, docName(d)), ` – ${d.name}`,
      d.error || !d.result?.found.length && !d.result?.unclear.length ? ". Not used, because no answers could be read from it." : ""))),
    h("p", { class: "quiet edit" }, h("a", { href: "#home" }, "Add or remove documents")));
}

// Every rule that needs a document that wasn't added, so nothing left out goes unmentioned.
function notChecked() {
  const all = AGENCIES.flatMap((a) => state.shown.agencies[a].results).filter((r) => r.rule);
  const topics = [...new Set(state.data.rules.map((r) => r.topic))].map((topic) => {
    const rules = (statuses) => new Set(all.filter((r) => r.rule.topic === topic && (!statuses || statuses.includes(r.status))).map((r) => r.rule.id)).size;
    return { topic, open: rules(["not_checked", "not_known"]), total: rules() };
  }).filter((t) => t.open);
  if (!topics.length) return null;
  return h("details", { class: "panel" }, h("summary", {}, `Topics not checked, or only partly checked (${topics.length})`),
    h("p", {}, "The documents you added don't cover these. This doesn't mean anything is wrong."),
    h("ul", {}, topics.map((t) => h("li", {}, h("strong", {}, t.topic), t.open === t.total ? ": not checked" : `: ${t.open} of ${t.total} checks not done`))));
}

function infoRow({ q, set, item }, edited) {
  const row = h("tr", { "data-missing": set[q.id] === undefined ? q.id : null });
  const kind = q.ask_for_each;
  const title = `${kind ? `${itemTitle(kind, item)} – ` : ""}${q.text}`;
  const fill = () => row.replaceChildren(
    h("th", { scope: "row" }, title),
    h("td", {}, answerText(q, set[q.id])),
    h("td", {}, sourceText(q, set)),
    h("td", { class: "edit" }, h("button", { type: "button", class: "text", "aria-label": `${set[q.id] === undefined ? "Add" : "Edit"}: ${title}`, onclick: open }, set[q.id] === undefined ? "Add" : "Edit")));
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
  const { found, source, quote, first, caution } = originOf(set, q.id) || {};
  if (found !== undefined) {
    const where = `${source}${quoted(quote)}`;
    return value === found ? [`Found in ${where}`, caution ? h("p", { class: "caution" }, caution) : null] : `Edited by you. It was ${answerText(q, found)} in ${where}`;
  }
  if (value === undefined) return "Not found";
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
