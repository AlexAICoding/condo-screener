// Everything the user has entered. It lives only in this page's memory: closing or reloading the tab erases it.
import { AGENCIES, LISTS } from "./engine.js";
import { todayText } from "./data.js";

export const DONT_KNOW = Symbol("Don't know");

export const state = {
  data: null,
  engine: null,
  sections: [],
  documents: [], // { id, name, size, type, pdf, result, error, busy }
  scope: new Set(), // the questions those documents can answer
  answers: {},
  lists: Object.fromEntries(Object.keys(LISTS).map((k) => [k, [{}]])),
  // Where a value came from: { found: value read from a document, source: "HOA budget, page 1", quote, caution, first: value before editing }
  origins: new WeakMap(),
  invalid: new Set(),
  screened: null,
  shown: null, // the screening the results page is showing
};

const plain = (set) => Object.fromEntries(Object.entries(set).map(([k, v]) => [k, v === DONT_KNOW ? null : v]));

export function update() {
  const typed = Object.fromEntries(Object.entries(state.lists).map(([k, l]) => [k, l.map(plain)]));
  const screened = state.engine.screen(plain(state.answers), typed, todayText(), state.scope);
  screened.today = todayText();
  screened.needed = state.engine.neededQuestions(screened);
  // A record of the answers behind this result, so later edits can be noticed.
  screened.answers = { main: { ...state.answers }, lists: Object.fromEntries(Object.entries(state.lists).map(([k, l]) => [k, l.map((x) => ({ ...x }))])) };
  state.screened = screened;
  return screened;
}

export const hasAnswers = () => Object.keys(state.answers).length > 0
  || Object.values(state.lists).some((l) => l.some((x) => Object.keys(x).length));

export function clearAll() {
  state.answers = {};
  state.scope = new Set();
  for (const kind of Object.keys(state.lists)) state.lists[kind] = [{}];
  state.invalid.clear();
  state.shown = null;
  update();
}

// ---------- Where each answer came from ----------

export function originOf(set, id) {
  return state.origins.get(set)?.[id];
}

export function setOrigin(set, id, origin) {
  if (!state.origins.has(set)) state.origins.set(set, {});
  state.origins.get(set)[id] = origin;
}

// ---------- Which questions are showing ----------

export const isShown = (q, item) => {
  const { screened } = state;
  if (screened.needed && !screened.needed.has(q.id)) return false;
  const asked = q.ask_for_each ? screened.items[q.ask_for_each][item]?.asked : screened.main.asked;
  return asked?.[q.id] === "yes";
};
export const slots = (section) => section.questions.flatMap((q) => q.ask_for_each
  ? state.lists[q.ask_for_each].map((set, item) => ({ q, item, set }))
  : [{ q, set: state.answers }]).filter((s) => isShown(s.q, s.item));
// Form 1076 answers name the line they came from. Other answers show the words that were found.
export const quoted = (quote) => (!quote ? "" : quote.startsWith("Form 1076, ") ? ` (${quote})` : `: “${quote}”`);

export const sentence = (t) => t[0].toUpperCase() + t.slice(1);
export function itemTitle(kind, item) {
  const name = state.lists[kind][item]?.[LISTS[kind].name];
  return `${sentence(kind)} ${item + 1}${typeof name === "string" ? `: ${name}` : ""}`;
}

// ---------- What changed between two screenings ----------

export function differences(before, after, overallLabels) {
  const out = [];
  const keys = (r) => new Map(r.results.filter((x) => x.rule && !["no_flag", "not_known", "not_checked"].includes(x.status))
    .map((x) => [`${x.rule.id}/${x.item ?? ""}/${x.status}`, x]));
  for (const agency of AGENCIES) {
    const [a, b] = [before.agencies[agency], after.agencies[agency]];
    const name = agency === "Fannie" ? "Fannie Mae" : "Freddie Mac";
    if (a.overall !== b.overall) out.push(`${name}: now "${overallLabels[b.overall]}". It was "${overallLabels[a.overall]}".`);
    if (a.type !== b.type) out.push(`${name}: the project type or waiver changed.`);
    const [ka, kb] = [keys(a), keys(b)];
    const topics = (from, other) => [...new Set([...from].filter(([k]) => !other.has(k)).map(([, x]) => x.rule.topic))].join(", ");
    const [added, gone] = [topics(kb, ka), topics(ka, kb)];
    if (added) out.push(`${name}, new items: ${added}.`);
    if (gone) out.push(`${name}, no longer showing: ${gone}.`);
  }
  return out;
}
