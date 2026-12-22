// The questionnaire: one topic at a time, with a list of topics beside it.
import { h } from "./dom.js";
import { field } from "./field.js";
import { LISTS } from "./engine.js";
import { isShown, progress, sentence, shownSections, slots, state, update } from "./state.js";

export function questionsPage(wanted) {
  const list = shownSections();
  let current = state.sections.find((s) => s.name === wanted);
  if (!current || !list.includes(current)) current = list[0];

  const nav = h("nav", { class: "sections", "aria-label": "Topics" });
  const body = h("div", { class: "sheet" });
  const foot = h("div", { class: "foot" });
  const status = h("p", { class: "waived-note", role: "status" });

  const refresh = () => {
    update();
    body.querySelectorAll("[data-q]").forEach((el) => {
      el.hidden = !isShown(state.engine.question.get(el.dataset.q), el.dataset.item === undefined ? undefined : Number(el.dataset.item));
    });
    body.querySelectorAll("[data-list]").forEach((el) => { el.hidden = !state.screened.items[el.dataset.list].length; });
    status.textContent = state.screened.needed ? "The project review may be waived for both agencies, so only the basic checks are asked." : "";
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
      if (!q.ask_for_each) { parts.push(field(q, state.answers, refresh)); continue; }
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
    const title = sentence(kind);
    const redraw = () => { update(); drawBody(); refresh(); };
    return h("div", { class: "group", "data-list": kind },
      state.lists[kind].map((set, i) => h("section", { class: "card", "aria-label": `${title} ${i + 1}` },
        h("div", { class: "card-head" },
          h("h2", {}, `${title} ${i + 1}`, !home && typeof set[named] === "string" ? `: ${set[named]}` : ""),
          home && state.lists[kind].length > 1 ? h("button", { type: "button", class: "text", onclick: () => {
            state.lists[kind].splice(i, 1);
            [...state.invalid].filter((k) => k.startsWith(`${kind}/`)).forEach((k) => state.invalid.delete(k));
            redraw();
          } }, `Remove ${kind} ${i + 1}`) : null),
        each.map((q) => field(q, set, refresh, i)))),
      home ? h("button", { type: "button", class: "button quiet", onclick: () => {
        state.lists[kind].push({});
        redraw();
        body.querySelectorAll(`[data-list="${kind}"] .card`)[state.lists[kind].length - 1].querySelector("input").focus();
      } }, `Add another ${kind}`) : null);
  }

  drawBody();
  refresh();
  return h("div", { class: "layout" }, nav, body);
}
