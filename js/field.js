// One question, with its help text, answer choices and "Don't know".
import { h } from "./dom.js";
import { DONT_KNOW, originOf, sentence, state } from "./state.js";
import { answerText } from "./format.js";

export function field(q, set, changed, item, prefix = "q") {
  const id = `${prefix}-${q.id}${item === undefined ? "" : `-${item}`}`;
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
    originOf(set, q.id)?.source ? h("p", { class: "source" }, foundText(q, originOf(set, q.id))) : null,
    q.form_1076_line ? h("p", { class: "line" }, `Form 1076: ${q.form_1076_line}`) : null,
  ];

  if (q.answer_type === "yes_no" || q.answer_type === "choice") {
    const options = q.answer_type === "yes_no" ? [["yes", "Yes"], ["no", "No"]] : q.choices.map((c) => [c, sentence(c)]);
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
    if (text) state.invalid.add(key); else state.invalid.delete(key);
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
  state.invalid.delete(key); // The box starts out with only a saved answer, or blank.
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

function foundText(q, { source, quote, found }) {
  return `Found in ${source}: ${answerText(q, found)}${quote ? ` (“${quote}”)` : ""}`;
}
