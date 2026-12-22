// The Documents page: read a PDF, show what was found, and let the user decide what to use.
import { h } from "./dom.js";
import { todayText } from "./data.js";
import { canAnswer, DOCUMENTS, findAnswers } from "./find.js";
import { answerText } from "./format.js";
import { isShown, originOf, setOrigin, state, update } from "./state.js";
import { readPdf } from "./pdf.js";

const reading = {}; // One entry for each kind of document that has been added

export function forgetDocuments() {
  Object.keys(reading).forEach((k) => delete reading[k]);
  added.clear();
}

export function documentsPage() {
  return [
    h("h1", {}, "Add documents"),
    h("p", { class: "lead" }, "This step is optional. The tool looks for answers in your PDFs, and you decide which ones to use."),
    h("p", {}, "Your files are read on this device and never sent anywhere. Scans, photos and handwriting can't be read, so you'll be asked for those answers."),
    ...DOCUMENTS.map(documentCard),
    h("p", {}, h("a", { class: "button", href: "#questions" }, "Continue to the questions")),
  ];
}

function documentCard(doc) {
  const card = h("section", { class: "panel document", "aria-label": doc.name });
  const draw = (moveFocus) => {
    const now = reading[doc.type];
    const input = h("input", { type: "file", accept: "application/pdf,.pdf", id: `file-${doc.type}`, onchange: () => input.files[0] && add(input.files[0]) });
    card.replaceChildren(
      h("h2", {}, doc.name),
      h("p", { class: "help", id: `help-${doc.type}` }, doc.help),
      h("p", {}, h("label", { class: "file button quiet" }, now ? "Replace the PDF" : "Choose a PDF", input)),
      h("div", { role: "status", tabindex: -1, class: "read" }, now?.busy ? h("p", {}, "Reading…") : now?.error ? h("p", { class: "notice" }, now.error) : null),
      now?.result ? review(doc, now, draw) : "");
    input.setAttribute("aria-label", `${now ? "Replace" : "Choose"} the PDF: ${doc.name}`);
    input.setAttribute("aria-describedby", `help-${doc.type}`);
    if (moveFocus) card.querySelector(".read, .review")?.focus();
  };
  const add = async (file) => {
    const mine = reading[doc.type] = { busy: true };
    draw();
    try {
      mine.result = findAnswers(doc.type, await readPdf(file), todayText());
    } catch (e) {
      mine.error = e.message;
    }
    mine.busy = false;
    if (reading[doc.type] !== mine) return; // A newer file was chosen while this one was being read.
    if (mine.result) {
      removeOld(doc.type);
      update();
    }
    draw(true);
  };
  draw();
  return card;
}

// A value the user typed or corrected is never replaced without asking.
const isOwn = (hit) => {
  if (hit.list) return false; // Items from a document are added as new ones, never mixed into the user's own.
  const set = state.answers;
  return set[hit.id] !== undefined && set[hit.id] !== originOf(set, hit.id)?.found;
};

// When a document is replaced, take out the answers that came from the old one. Edited answers stay.
function removeOld(type) {
  for (const set of [state.answers, ...Object.values(state.lists).flat()]) {
    for (const id of Object.keys(set)) {
      const origin = originOf(set, id);
      if (origin?.type !== type) continue;
      if (set[id] === origin.found) delete set[id];
      setOrigin(set, id, undefined);
    }
  }
  for (const [kind, items] of Object.entries(state.lists)) {
    state.lists[kind] = items.filter((item) => !added.get(type)?.has(item) || Object.keys(item).length);
    if (!state.lists[kind].length) state.lists[kind].push({});
  }
  added.delete(type);
}

const added = new Map(); // List items, such as special assessments, that each document added

function use(doc, hit, items) {
  let set = state.answers;
  if (hit.list) {
    const key = `${hit.list.kind}/${hit.list.item}`;
    if (!items.has(key)) {
      // Each list starts with one empty item. Fill that one first.
      const list = state.lists[hit.list.kind];
      const empty = list.find((item) => !Object.keys(item).length);
      items.set(key, empty || {});
      if (!empty) list.push(items.get(key));
      if (!added.has(doc.type)) added.set(doc.type, new Set());
      added.get(doc.type).add(items.get(key));
    }
    set = items.get(key);
  }
  set[hit.id] = hit.value;
  setOrigin(set, hit.id, { type: doc.type, found: hit.value, source: `${doc.name}, page ${hit.page}`, quote: hit.quote });
}

function review(doc, now, draw) {
  const { found, unclear, mentions, blankPages } = now.result;
  const q = (id) => state.engine.question.get(id);
  const title = (hit) => `${hit.list ? `${hit.list.kind[0].toUpperCase()}${hit.list.kind.slice(1)} ${hit.list.item + 1} in this document – ` : ""}${q(hit.id).text}`;
  const picks = new Map();
  const own = (hit) => (isOwn(hit) && state.answers[hit.id] !== hit.value ? h("p", { class: "caution" }, `Your answer is ${answerText(q(hit.id), state.answers[hit.id])}. Check this to use the document's instead.`) : null);

  const missing = canAnswer(doc.type).filter((id) => ![...found, ...unclear].some((x) => x.id === id) && isShown(q(id)) && state.answers[id] === undefined);
  const notOnForm = doc.type === "questionnaire" ? state.data.questions.filter((x) => x.form_1076_line && !x.ask_for_each && isShown(x)
    && state.answers[x.id] === undefined && !missing.includes(x.id) && ![...found, ...unclear].some((f) => f.id === x.id)).map((x) => x.id) : [];
  const listOf = (ids) => h("ul", {}, ids.map((id) => h("li", {}, q(id).text)));

  const parts = [
    blankPages.length ? h("p", { class: "notice" }, blankPages.length > 8 || !(found.length + unclear.length)
      ? "Most or all of this file looks like a scan or photo, so it can't be read. Please type its answers in the questions."
      : `${blankPages.length === 1 ? "Page" : "Pages"} ${blankPages.join(", ")} couldn't be read. ${blankPages.length === 1 ? "It" : "They"} may be a scan or photo.`) : null,
    ...mentions.map((m) => h("p", { class: "notice" }, m)),
  ];

  if (now.used !== undefined) {
    parts.push(h("p", { class: "source" }, now.used === 0 ? "No answers were added." : `${now.used} ${now.used === 1 ? "answer was" : "answers were"} added. You can change any of them in the questions or on the results page.`));
  } else if (found.length + unclear.length) {
    parts.push(
      h("h3", {}, "Check what was found"),
      h("ul", { class: "found" },
        found.map((hit) => {
          // Anything that needs a closer look starts unchecked, so the user has to choose it.
          const box = h("input", { type: "checkbox" });
          box.checked = !hit.caution && !isOwn(hit);
          picks.set(hit.key, () => (box.checked ? hit : null));
          return h("li", {}, h("label", {}, box, h("span", {}, h("strong", {}, title(hit)), " ", h("span", { class: "answer" }, answerText(q(hit.id), hit.value)))),
            h("p", { class: "quiet" }, `Page ${hit.page}: “${hit.quote}”`), hit.note ? h("p", { class: "quiet" }, hit.note) : null, hit.caution ? h("p", { class: "caution" }, hit.caution) : null, own(hit));
        }),
        unclear.map((u) => {
          const name = `pick-${doc.type}-${u.key}`;
          const radios = u.options.map((o) => [o, h("input", { type: "radio", name })]);
          picks.set(u.key, () => radios.find(([, r]) => r.checked)?.[0] || null);
          return h("li", {}, h("fieldset", {}, h("legend", {}, h("strong", {}, title(u))), h("p", { class: "caution" }, `More than one possible answer was found. Pick the right one. ${u.caution || ""}`),
            radios.map(([o, r]) => h("label", {}, r, h("span", {}, h("span", { class: "answer" }, answerText(q(u.id), o.value)), h("span", { class: "quiet" }, ` Page ${o.page}: “${o.quote}”`)))),
            h("label", {}, Object.assign(h("input", { type: "radio", name }), { checked: true }), h("span", {}, "None of these. I'll answer it myself."))));
        })),
      h("button", { type: "button", class: "button", onclick: () => {
        const chosen = [...picks.values()].map((f) => f()).filter(Boolean);
        const items = new Map();
        chosen.forEach((hit) => use(doc, hit, items));
        now.used = chosen.length;
        update();
        draw(true);
      } }, "Use the checked answers"));
  } else if (!blankPages.length) {
    parts.push(h("p", { class: "notice" }, "No answers were found in this file. Please type them in the questions."));
  }
  if (missing.length) parts.push(h("h3", {}, "Couldn't find"), h("p", {}, "You'll be asked for these."), listOf(missing));
  if (notOnForm.length) parts.push(h("details", {}, h("summary", {}, `Form 1076 questions this document didn't answer (${notOnForm.length})`),
    h("p", {}, "A lender may ask the HOA or management company for these."), listOf(notOnForm)));
  return h("div", { class: "review", tabindex: -1 }, parts);
}
