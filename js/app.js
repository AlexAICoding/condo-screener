import { loadAll, todayText } from "./data.js";
import { AGENCIES, LISTS } from "./engine.js";
import { h } from "./dom.js";

const DONT_KNOW = Symbol("Don't know");
const main = document.getElementById("main");
const FULL_NAME = { Fannie: "Fannie Mae", Freddie: "Freddie Mac" };
const TYPE_LABEL = {
  waived: "Project review may be waived",
  established: "Screened as an established project",
  new: "Screened as a new project",
  unknown: "Project type not known yet",
};
const OVERALL = {
  clear: "Red flag found",
  potential: "Potential red flag – review",
  needs_info: "Needs more information",
  none: "No red flags found in your answers",
};

// Answers live only in this page's memory. Closing or reloading the tab erases them.
const answers = {};
const lists = Object.fromEntries(Object.keys(LISTS).map((k) => [k, [{}]]));
const invalid = new Set();

let data, engine, sections, screened;

start();

async function start() {
  try {
    const loaded = await loadAll();
    if (loaded.problems.length) {
      return main.replaceChildren(
        h("h1", {}, "The rules files need fixing"),
        h("p", {}, "The tool won't screen a project until these are fixed."),
        h("ul", {}, loaded.problems.map((p) => h("li", {}, p))));
    }
    ({ data, engine } = loaded);
  } catch (e) {
    return main.replaceChildren(h("h1", {}, "The tool couldn't start"), h("p", { class: "notice" }, e.message));
  }
  const names = [...new Set(data.questions.map((q) => q.section))];
  sections = names.map((name) => ({ name, questions: data.questions.filter((q) => q.section === name) }));
  update();
  addEventListener("hashchange", () => show(true));
  addEventListener("beforeunload", (e) => { if (hasAnswers()) e.preventDefault(); });
  show(false);
}

const hasAnswers = () => Object.keys(answers).length > 0 || Object.values(lists).some((l) => l.some((x) => Object.keys(x).length));
const plain = (set) => Object.fromEntries(Object.entries(set).map(([k, v]) => [k, v === DONT_KNOW ? null : v]));

function update() {
  const typed = Object.fromEntries(Object.entries(lists).map(([k, l]) => [k, l.map(plain)]));
  screened = engine.screen(plain(answers), typed, todayText());
  screened.needed = engine.neededQuestions(screened);
}

// ---------- Which questions are showing ----------

const isShown = (q, item) => {
  if (screened.needed && !screened.needed.has(q.id)) return false;
  const asked = q.ask_for_each ? screened.items[q.ask_for_each][item]?.asked : screened.main.asked;
  return asked?.[q.id] === "yes";
};
const slots = (section) => section.questions.flatMap((q) => q.ask_for_each
  ? lists[q.ask_for_each].map((set, item) => ({ q, item, set }))
  : [{ q, set: answers }]).filter((s) => isShown(s.q, s.item));
const shownSections = () => sections.filter((s) => slots(s).length);
const progress = (list) => ({ done: list.filter((s) => s.set[s.q.id] !== undefined).length, total: list.length });

// ---------- Pages ----------

function show(moveFocus) {
  const [page, part] = location.hash.slice(1).split("/");
  if (page === "main") return;
  const view = { questions: () => questionsPage(decodeURIComponent(part || "")), results: resultsPage }[page] || homePage;
  document.querySelectorAll(".top nav a").forEach((a) => {
    if (a.getAttribute("href") === `#${page}`) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  main.replaceChildren(...[view()].flat());
  if (moveFocus) {
    scrollTo(0, 0);
    main.focus({ preventScroll: true });
  }
}

function disclosure() {
  const text = data.guides.disclosure.replace(/\{(\w+)\}/g, (_, k) => data.guides.versions[k] ?? "");
  const [first, ...rest] = text.split(/(?<=eligibility decisions\.) /);
  return h("aside", { class: "disclosure", "aria-label": "Disclosure" }, h("strong", {}, first), rest.length ? ` ${rest.join(" ")}` : "");
}

function homePage() {
  return [
    h("h1", {}, "See what a lender may question about a condo project"),
    h("p", { class: "lead" }, "Answer questions from the condo questionnaire, budget and insurance. The tool compares your answers with the Fannie Mae and Freddie Mac condo guidelines, points out possible red flags, and lists what a lender may ask for."),
    h("p", {}, h("a", { class: "button", href: "#questions" }, hasAnswers() ? "Continue the questions" : "Start the questions")),
    h("h2", {}, "Helpful to have"),
    h("ul", {},
      h("li", {}, "The completed condo questionnaire, such as Form 1076"),
      h("li", {}, "The HOA's current budget, and its reserve study if there is one"),
      h("li", {}, "The master insurance policy, plus flood coverage if it's in a flood zone")),
    h("p", {}, "If you don't have an answer, choose Don't know. The results will show what's missing."),
    h("h2", {}, "Your answers stay on your device"),
    h("p", {}, "Nothing you enter is saved or sent anywhere. Closing or reloading this page erases it. Please don't enter borrower names, loan numbers or other personal details."),
    disclosure(),
  ];
}

function questionsPage(wanted) {
  const list = shownSections();
  let current = sections.find((s) => s.name === wanted);
  if (!current || !list.includes(current)) current = list[0];

  const nav = h("nav", { class: "sections", "aria-label": "Topics" });
  const body = h("div", { class: "sheet" });
  const foot = h("div", { class: "foot" });
  const status = h("p", { class: "waived-note", role: "status" });

  const refresh = () => {
    update();
    body.querySelectorAll("[data-q]").forEach((el) => {
      el.hidden = !isShown(engine.question.get(el.dataset.q), el.dataset.item === undefined ? undefined : Number(el.dataset.item));
    });
    body.querySelectorAll("[data-list]").forEach((el) => { el.hidden = !screened.items[el.dataset.list].length; });
    status.textContent = screened.needed ? "The project review may be waived for both agencies, so only the basic checks are asked." : "";
    drawAround();
  };

  function drawAround() {
    const visible = shownSections();
    const open = nav.querySelector("details")?.open;
    const total = progress(visible.flatMap(slots));
    nav.replaceChildren(h("details", { open: open ?? matchMedia("(min-width: 56rem)").matches },
      h("summary", {}, `Topics: ${total.done} of ${total.total} questions answered`),
      h("ol", {}, visible.map((s) => {
        const p = progress(slots(s));
        return h("li", {}, h("a", { href: `#questions/${encodeURIComponent(s.name)}`, "aria-current": s === current ? "step" : null },
          h("span", {}, s.name),
          h("span", { class: p.done === p.total ? "count done" : "count" }, p.done === p.total ? "Done" : `${p.done} of ${p.total}`)));
      }))));
    const at = visible.indexOf(current);
    const link = (s, text, cls) => h("a", { class: cls, href: `#questions/${encodeURIComponent(s.name)}` }, text);
    foot.replaceChildren(
      at > 0 ? link(visible[at - 1], `Back: ${visible[at - 1].name}`, "button quiet") : h("span"),
      at < visible.length - 1 ? link(visible[at + 1], `Next: ${visible[at + 1].name}`, "button") : h("a", { class: "button", href: "#results" }, "See the results"));
  }

  function drawBody() {
    const parts = [h("h1", {}, current.name), status];
    const doneLists = new Set();
    for (const q of current.questions) {
      if (!q.ask_for_each) { parts.push(field(q, answers, refresh)); continue; }
      if (doneLists.has(q.ask_for_each)) continue;
      doneLists.add(q.ask_for_each);
      parts.push(listGroup(q.ask_for_each));
    }
    body.replaceChildren(...parts, foot);
  }

  // One card for each special assessment, major expense or legal case.
  function listGroup(kind) {
    const each = current.questions.filter((q) => q.ask_for_each === kind);
    const named = LISTS[kind].name;
    // Cards are added and removed where the name is asked. Other topics just show the same cards.
    const home = each.some((q) => q.id === named);
    const title = kind[0].toUpperCase() + kind.slice(1);
    const redraw = () => { update(); drawBody(); refresh(); };
    return h("div", { class: "group", "data-list": kind },
      lists[kind].map((set, i) => h("section", { class: "card", "aria-label": `${title} ${i + 1}` },
        h("div", { class: "card-head" },
          h("h2", {}, `${title} ${i + 1}`, !home && typeof set[named] === "string" ? `: ${set[named]}` : ""),
          home && lists[kind].length > 1 ? h("button", { type: "button", class: "text", onclick: () => {
            lists[kind].splice(i, 1);
            [...invalid].filter((k) => k.startsWith(`${kind}/`)).forEach((k) => invalid.delete(k));
            redraw();
          } }, `Remove ${kind} ${i + 1}`) : null),
        each.map((q) => field(q, set, refresh, i)))),
      home ? h("button", { type: "button", class: "button quiet", onclick: () => {
        lists[kind].push({});
        redraw();
        body.querySelectorAll(`[data-list="${kind}"] .card`)[lists[kind].length - 1].querySelector("input").focus();
      } }, `Add another ${kind}`) : null);
  }

  drawBody();
  refresh();
  return h("div", { class: "layout" }, nav, body);
}

// ---------- One question ----------

function field(q, set, changed, item) {
  const id = `q-${q.id}${item === undefined ? "" : `-${item}`}`;
  const key = `${q.ask_for_each || ""}/${item ?? ""}/${q.id}`;
  const value = set[q.id];
  const helpId = q.help ? `${id}-help` : null;
  const save = (v) => {
    if (v === undefined) delete set[q.id];
    else set[q.id] = v;
    changed();
  };
  const attrs = { class: "field", "data-q": q.id, "data-item": item };
  const extras = [
    q.help ? h("p", { class: "help", id: helpId }, q.help) : null,
    q.form_1076_line ? h("p", { class: "line" }, `Form 1076: ${q.form_1076_line}`) : null,
  ];

  if (q.answer_type === "yes_no" || q.answer_type === "choice") {
    const options = q.answer_type === "yes_no" ? [["yes", "Yes"], ["no", "No"]] : q.choices.map((c) => [c, c[0].toUpperCase() + c.slice(1)]);
    // "not sure" already is this question's own way of saying Don't know.
    const all = q.choices?.includes("not sure") ? options : [...options, [DONT_KNOW, "Don't know"]];
    return h("fieldset", { ...attrs, id, tabindex: -1, "aria-describedby": helpId },
      h("legend", {}, q.text), extras,
      h("div", { class: "options" }, all.map(([v, label]) => {
        const input = h("input", { type: "radio", name: id, onchange: () => save(v) });
        input.checked = value === v;
        return h("label", {}, input, h("span", {}, label));
      })));
  }

  const errorId = `${id}-error`;
  const error = h("p", { class: "error", id: errorId, role: "alert" });
  const input = h("input", {
    id: `${id}-input`,
    type: q.answer_type === "date" ? "date" : "text",
    inputmode: q.answer_type === "money" ? "decimal" : q.answer_type === "number" ? "numeric" : null,
    autocomplete: "off",
    maxlength: q.answer_type === "date" ? null : 80,
    "aria-describedby": [helpId, errorId].filter(Boolean).join(" "),
    max: q.answer_type === "date" ? "2100-12-31" : null,
  });
  const unknown = h("input", { type: "checkbox", onchange: () => {
    if (unknown.checked) { input.value = ""; setError(""); save(DONT_KNOW); }
    else save(undefined);
  } });
  const setError = (text) => {
    error.textContent = text;
    input.toggleAttribute("aria-invalid", Boolean(text));
    if (text) invalid.add(key); else invalid.delete(key);
  };
  const readInput = () => {
    unknown.checked = false;
    if (input.validity.badInput) { setError("Enter a full date."); return save(undefined); }
    const [v, problem] = readValue(q, input.value);
    setError(problem || "");
    save(v);
  };
  // Dates report each keystroke as a change, so wait until the user has finished.
  input.addEventListener(q.answer_type === "date" ? "blur" : "change", readInput);
  if (q.answer_type === "date") input.addEventListener("change", () => { if (/^(19|20)\d\d-/.test(input.value)) readInput(); });
  invalid.delete(key); // The box starts out with only a saved answer, or blank.
  if (value === DONT_KNOW) unknown.checked = true;
  else if (value !== undefined) input.value = typeof value === "number" ? value.toLocaleString("en-US", { maximumFractionDigits: 2, useGrouping: q.id !== "budget_year" }) : value;

  return h("div", { ...attrs, id, tabindex: -1 },
    h("label", { class: "question", for: input.id }, q.text), extras,
    h("div", { class: "entry" },
      h("span", { class: q.answer_type === "money" ? "box money" : "box" }, input),
      h("label", { class: "dont-know" }, unknown, h("span", {}, "Don't know"))),
    error);
}

// Turns typed text into a value, or explains what is wrong with it.
function readValue(q, text) {
  const t = text.trim();
  if (!t) return [undefined];
  if (q.answer_type === "text") return [t];
  if (q.answer_type === "date") return /^(19|20)\d\d-\d\d-\d\d$/.test(t) ? [t] : [undefined, "Check the year."];
  const n = t.replace(/^\$\s*/, "");
  if (!/^(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/.test(n)) return [undefined, "Enter a number, such as 1,250."];
  const number = Number(n.replaceAll(",", ""));
  if (q.answer_type === "number" && !Number.isInteger(number)) return [undefined, "Enter a whole number."];
  if (["total_units", "total_sqft"].includes(q.id) && number === 0) return [undefined, "This must be more than 0."];
  if (q.id === "budget_year" && (number < 1990 || number > 2100)) return [undefined, "Enter a year, such as 2026."];
  return [number];
}

// ---------- Results (a plain first version) ----------

function resultsPage() {
  update();
  const { done } = progress(shownSections().flatMap(slots));
  return [
    h("h1", {}, "Results"),
    disclosure(),
    done === 0 ? h("p", {}, "You haven't answered any questions yet. ", h("a", { href: "#questions" }, "Start the questions")) : null,
    invalid.size ? h("p", { class: "notice" }, "An entry the tool couldn't read was left out. Look for the red message under that question.") : null,
    done === 0 ? null : h("div", { class: "agencies" }, AGENCIES.map((a) => agencyResult(screened.agencies[a]))),
    done === 0 ? null : disclosure(),
  ].filter(Boolean);
}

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
  const q = engine.question.get(id);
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
  let about = "";
  if (item !== undefined) {
    const name = lists[rule.check_each][item]?.[LISTS[rule.check_each].name];
    about = `${rule.check_each[0].toUpperCase()}${rule.check_each.slice(1)} ${item + 1}${typeof name === "string" ? `: ${name}` : ""}`;
  }
  return h("li", { class: cls },
    h("p", { class: "topic" }, [rule.topic, about].filter(Boolean).join(" · ")),
    h("p", {}, rule.explanation),
    mayApply ? h("p", { class: "quiet" }, "May not apply if the project review is waived.") : null,
    rule.lender_may_request?.length ? h("div", { class: "ask" }, h("p", {}, "A lender may ask for:"), h("ul", {}, rule.lender_may_request.map((x) => h("li", {}, x))), h("p", { class: "quiet" }, `From: ${rule.request_from.join(", ")}`)) : null,
    h("p", { class: "quiet" }, `Source: ${rule.guide_section}`));
}
