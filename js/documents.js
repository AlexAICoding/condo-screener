// The documents the user added, and the answers taken from them. Everything stays in this page's memory.
import { h } from "./dom.js";
import { todayText } from "./data.js";
import { coverage, detectType, DOCUMENTS, findAnswers } from "./find.js";
import { answerText } from "./format.js";
import { originOf, quoted, sentence, setOrigin, state, update } from "./state.js";
import { readPdf } from "./pdf.js";

let nextId = 1;
const picks = new Map(); // What the user chose when a document had more than one possible answer. null means none of them.

export const docName = (doc) => (doc.result?.isForm ? "Condo questionnaire (Form 1076)" : DOCUMENTS.find((d) => d.type === doc.type)?.name || "Unknown document");
export const readable = () => state.documents.filter((d) => d.result && d.result.found.length + d.result.unclear.length);

export function forgetDocuments() {
  state.documents.length = 0;
  picks.clear();
}

// ---------- Turning documents into answers ----------

// Collects what every document says. If two documents disagree, the user picks.
function collect() {
  const groups = new Map();
  for (const doc of state.documents) {
    if (!doc.result) continue;
    const add = (hit, unsure) => {
      const key = hit.list ? `${doc.id}/${hit.key}` : hit.id;
      if (!groups.has(key)) groups.set(key, { key, id: hit.id, list: hit.list, doc, options: [], unsure: false });
      const g = groups.get(key);
      if (unsure) g.unsure = true;
      if (!g.options.some((o) => o.value === hit.value)) g.options.push({ ...hit, doc });
    };
    doc.result.found.forEach((hit) => add(hit, hit.confirm));
    doc.result.unclear.forEach((u) => u.options.forEach((o) => add({ ...o, key: u.key, list: u.list }, true)));
  }
  return [...groups.values()].map((g) => ({ ...g, unsure: g.unsure || g.options.length > 1 }));
}

const isOwn = (set, id) => set[id] !== undefined && set[id] !== originOf(set, id)?.found;

// Works the answers out again after a document is added, changed or removed. Answers the user typed stay.
export function refreshAnswers() {
  for (const set of [state.answers, ...Object.values(state.lists).flat()]) {
    for (const id of Object.keys(set)) {
      if (isOwn(set, id)) continue;
      delete set[id];
      setOrigin(set, id, undefined);
    }
  }
  // Items such as special assessments belong to the document they came from.
  for (const kind of Object.keys(state.lists)) state.lists[kind] = [];
  const wanted = new Set();
  for (const g of collect()) {
    const pick = picks.get(g.key);
    const hit = g.unsure ? g.options.find((o) => o.value === pick) : g.options[0];
    let set = state.answers;
    if (g.list) {
      g.doc.items ??= new Map();
      const item = `${g.list.kind}/${g.list.item}`;
      if (!g.doc.items.has(item)) g.doc.items.set(item, {});
      set = g.doc.items.get(item);
      if (!state.lists[g.list.kind].includes(set)) state.lists[g.list.kind].push(set);
    } else wanted.add(g.id);
    if (!hit) continue;
    setOrigin(set, g.id, { found: hit.value, source: `${DOCUMENTS.find((d) => d.type === hit.doc.type).name}, page ${hit.page}`, quote: hit.quote, caution: hit.caution || hit.note });
    if (set[g.id] === undefined) set[g.id] = hit.value;
  }
  for (const kind of Object.keys(state.lists)) if (!state.lists[kind].length) state.lists[kind].push({});
  state.scope = new Set(state.documents.filter((d) => d.result).flatMap((d) => coverage({ type: d.type, isForm: d.result.isForm }, state.data.questions)));
  // A typed answer only makes sense while the document it was for is still here.
  for (const id of Object.keys(state.answers)) if (!state.scope.has(id) && !wanted.has(id)) delete state.answers[id];
  update();
}

// The answers waiting for the user to pick one.
export const toCheck = () => collect().filter((g) => g.unsure);
export const stillToCheck = () => toCheck().filter((g) => !picks.has(g.key) && !(g.list ? false : isOwn(state.answers, g.id)));

// ---------- The upload area ----------

const sourceLine = (name, { page, quote }) => `${name}, page ${page}${quoted(quote)}`;
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

export function documentsPanel() {
  const list = h("div", { class: "documents" });
  const status = h("p", { class: "hidden-text", role: "status" });
  const input = h("input", { type: "file", accept: "application/pdf,.pdf", multiple: true, id: "add-files", "aria-label": "Add PDFs", "aria-describedby": "add-help", onchange: async () => {
    const files = [...input.files];
    input.value = "";
    await Promise.all(files.map(add));
  } });
  const panel = h("div", {},
    h("label", { class: "drop" }, input, h("span", { class: "button" }, "Choose PDFs"), h("span", { class: "help", id: "add-help" }, "Or drag them here. You can add one document or several.")),
    status, list);

  function draw() {
    const waiting = toCheck();
    list.replaceChildren(
      ...state.documents.map(card),
      waiting.length ? pleaseCheck(waiting) : "",
      readable().length && !state.documents.some((d) => d.busy) ? h("p", { class: "go" }, h("a", { class: "button", href: "#results" }, "See the results")) : "");
  }

  async function add(file) {
    // Adding the same file again replaces it.
    const old = state.documents.find((d) => d.name === file.name && d.size === file.size);
    const doc = { id: old?.id || nextId++, name: file.name, size: file.size, busy: true };
    if (old) state.documents[state.documents.indexOf(old)] = doc;
    else state.documents.push(doc);
    draw();
    try {
      doc.pdf = await readPdf(file);
      doc.type = detectType(doc.pdf.pages);
      if (doc.type) doc.result = findAnswers(doc.type, doc.pdf, todayText());
    } catch (e) {
      doc.error = e.message;
    }
    doc.busy = false;
    if (!state.documents.includes(doc)) return; // Removed while it was being read.
    refreshAnswers();
    draw();
    status.textContent = `${file.name}: ${summary(doc)}`;
  }

  function summary(doc) {
    if (doc.busy) return "Reading…";
    if (doc.error) return doc.error;
    const blank = doc.pdf.pages.filter((p) => p.blank).map((p) => p.number);
    if (blank.length === doc.pdf.pages.length) return "This looks like a scan or photo, so it can't be read.";
    if (!doc.type) return "The tool couldn't tell what this document is. Choose its type.";
    const n = new Set(doc.result.found.map((f) => f.key)).size + doc.result.unclear.length;
    return n ? `${count(n, "answer", "answers")} found.` : "No answers were found in this document.";
  }

  function card(doc) {
    const pick = h("select", { id: `type-${doc.id}`, onchange: () => {
      doc.type = pick.value || null;
      doc.items = undefined;
      doc.result = doc.type ? findAnswers(doc.type, doc.pdf, todayText()) : null;
      refreshAnswers();
      draw();
      document.getElementById(`type-${doc.id}`)?.focus();
    } }, doc.type ? null : h("option", { value: "" }, "Choose…"), DOCUMENTS.map((d) => h("option", { value: d.type }, d.name)));
    pick.value = doc.type || "";
    const all = doc.pdf?.pages.length;
    const blank = doc.pdf?.pages.filter((p) => p.blank).map((p) => p.number) || [];
    return h("section", { class: "panel document", "aria-label": doc.name },
      h("div", { class: "card-head" }, h("h2", {}, doc.name),
        h("button", { type: "button", class: "text", "aria-label": `Remove ${doc.name}`, onclick: () => {
          state.documents.splice(state.documents.indexOf(doc), 1);
          refreshAnswers();
          draw();
          input.focus();
        } }, "Remove")),
      doc.pdf && blank.length < all ? h("p", { class: "kind" }, h("label", { for: pick.id }, "Document type"), pick) : null,
      h("p", { class: doc.error || blank.length === all || (!doc.busy && !doc.type) ? "notice" : null }, summary(doc)),
      blank.length && blank.length < all ? h("p", { class: "notice" }, `${blank.length === 1 ? "Page" : "Pages"} ${blank.join(", ")} couldn't be read. ${blank.length === 1 ? "It" : "They"} may be a scan or photo.`) : null,
      doc.result?.mentions.map((m) => h("p", { class: "notice" }, m)));
  }

  function pleaseCheck(groups) {
    const q = (id) => state.engine.question.get(id);
    return h("section", { class: "panel check", id: "please-check" }, h("h2", {}, "Please check"),
      h("p", {}, "The tool isn't sure about these. An answer isn't used until you pick it."),
      h("ul", { class: "found" }, groups.map((g) => {
        const name = `pick-${g.key}`;
        const choose = (value) => { picks.set(g.key, value); if (!g.list) delete state.answers[g.id]; refreshAnswers(); };
        const radio = (value, ...label) => {
          const r = h("input", { type: "radio", name, onchange: () => choose(value) });
          r.checked = picks.has(g.key) && picks.get(g.key) === value;
          return h("label", {}, r, h("span", {}, label));
        };
        const why = g.options.length > 1 ? "More than one possible answer was found." : "";
        return h("li", {}, h("fieldset", {},
          h("legend", {}, h("strong", {}, `${g.list ? `${sentence(g.list.kind)} ${g.list.item + 1}: ` : ""}${q(g.id).text}`)),
          h("p", { class: "caution" }, [why, g.options.find((o) => o.caution)?.caution].filter(Boolean).join(" ")),
          g.options.map((o) => radio(o.value, h("span", { class: "answer" }, answerText(q(g.id), o.value)), h("span", { class: "quiet" }, ` ${sourceLine(DOCUMENTS.find((d) => d.type === o.doc.type).name, o)}`))),
          radio(null, g.options.length > 1 ? "None of these, or not sure" : "No, or not sure")));
      })));
  }

  draw();
  return panel;
}
