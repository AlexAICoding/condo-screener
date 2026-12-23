// Looks for mistakes in the rules files, such as a misspelled question name, before any screening runs.
import { choicesIn, namesIn } from "./expression.js";
import { LISTS } from "./engine.js";

const LEVELS = ["clear", "potential", "needs_info", "note", "watch"];
const TYPES = ["yes_no", "number", "money", "date", "choice", "text"];
const RULE_LINES = ["id", "agency", "topic", "guide_section", "effective_date", "goes_by_application_date", "applies_when", "runs_if_waived", "check_each", "questions", "must_answer", "limit", "flag_when", "show_math", "show_answers", "flag_level", "explanation", "partial_when", "partial_explanation", "lender_may_request", "request_from", "owner_checked"];
const REQUIRED = ["id", "agency", "topic", "guide_section", "questions", "flag_when", "flag_level", "explanation", "request_from", "owner_checked"];
const QUESTION_LINES = ["id", "section", "text", "label", "help", "answer_type", "choices", "ask_when", "ask_for_each", "form_1076_line"];
const BANNED = /\b(non-)?(in)?eligible\b|warrantable|\bapproved\b/i;

export function checkFiles({ questions, calculations, projectTypes, rules }) {
  const problems = [];
  const say = (where, what) => problems.push(`${where}: ${what}.`);
  const known = new Map(questions.map((q) => [q.id, q]));
  const calculated = new Set(calculations.map((c) => c.id));

  const formula = (where, source, allowed, limit) => {
    try {
      for (const name of namesIn(source)) {
        if (name === "today" || (name === "limit" && limit)) continue;
        if (name === "limit") say(where, "uses \"limit\" but has no limit line");
        else if (!allowed(name)) say(where, `"${name}" is not a question that comes before this, or a calculation`);
      }
      for (const [name, choice] of choicesIn(source)) {
        const q = known.get(name);
        if (!q || typeof choice !== "string") continue;
        const list = q.answer_type === "yes_no" ? ["yes", "no"] : q.choices;
        if (list && !list.includes(choice)) say(where, `"${choice}" is not one of the choices for "${name}"`);
      }
    } catch (e) {
      say(where, e.message.replace(/\.$/, ""));
    }
  };
  const formulas = new Map(calculations.map((c) => [c.id, c.formula]));
  const names = (source) => namesIn(source).flatMap((n) => formulas.has(n) ? names(formulas.get(n)) : [n]);
  const anyName = (name) => known.has(name) || calculated.has(name);

  const seen = new Set();
  for (const q of questions) {
    const where = `questions.yaml, "${q.id}"`;
    if (seen.has(q.id) || calculated.has(q.id)) say(where, "this id is used twice");
    if (q.ask_when) formula(where, q.ask_when, (n) => seen.has(n) || calculated.has(n));
    seen.add(q.id);
    Object.keys(q).filter((k) => !QUESTION_LINES.includes(k)).forEach((k) => say(where, `"${k}" is not a line the tool knows`));
    if (!q.text || !q.section) say(where, "the text or section is missing");
    if (!TYPES.includes(q.answer_type)) say(where, `"${q.answer_type}" is not an answer type`);
    if ((q.answer_type === "choice") !== Array.isArray(q.choices)) say(where, "choices are needed for a choice question, and only there");
    if (q.ask_for_each && !LISTS[q.ask_for_each]) say(where, `"${q.ask_for_each}" is not something the tool can ask about more than once`);
  }

  calculations.forEach((c) => formula(`calculations.yaml, "${c.id}"`, c.formula, anyName));
  for (const agency of ["Fannie", "Freddie"]) {
    const p = projectTypes.find((x) => x.agency === agency);
    if (!p) { say("project-types.yaml", `${agency} is missing`); continue; }
    [...p.waiver.any_of, ...p.waiver.unless, ...p.established.all_of].forEach((t) => formula(`project-types.yaml, ${agency}, "${t.reason}"`, t.when, anyName));
  }

  const ids = new Set();
  for (const r of rules) {
    const where = `rules.yaml, "${r.id}"`;
    if (ids.has(r.id)) say(where, "this id is used twice");
    ids.add(r.id);
    Object.keys(r).filter((k) => !RULE_LINES.includes(k)).forEach((k) => say(where, `"${k}" is not a line the tool knows`));
    const blank = REQUIRED.filter((k) => r[k] === undefined || r[k] === null || r[k] === "");
    if (blank.length) { say(where, `these lines are missing or blank: ${blank.join(", ")}`); continue; }
    if (!["Fannie", "Freddie", "Both"].includes(r.agency)) say(where, "agency must be Fannie, Freddie or Both");
    if (!LEVELS.includes(r.flag_level)) say(where, `"${r.flag_level}" is not a flag level`);
    if (r.effective_date && !/^\d{4}-\d{2}-\d{2}$/.test(r.effective_date)) say(where, "effective_date must look like 2027-01-04");
    if (r.limit !== undefined && typeof r.limit !== "number") say(where, "limit must be a number without quotes");
    for (const k of ["runs_if_waived", "must_answer", "goes_by_application_date", "owner_checked"]) {
      if (r[k] !== undefined && !["yes", "no"].includes(r[k])) say(where, `${k} must be "yes" or "no"`);
    }
    if (r.check_each && !LISTS[r.check_each]) say(where, `"${r.check_each}" is not something the tool can check more than once`);
    if (Boolean(r.partial_when) !== Boolean(r.partial_explanation)) say(where, "partial_when and partial_explanation go together");
    if (r.partial_when) formula(where, r.partial_when, anyName, r.limit !== undefined);
    if (BANNED.test(`${r.explanation} ${r.partial_explanation || ""}`)) say(where, "the explanation uses a word the tool must never show as a result");
    r.questions.filter((id) => !known.has(id)).forEach((id) => say(where, `"${id}" is not a question`));
    formula(where, r.flag_when, anyName, r.limit !== undefined);
    const when = r.applies_when || {};
    Object.keys(when).filter((k) => !["project_type", "min_units", "max_units", "condition"].includes(k)).forEach((k) => say(where, `"${k}" can't be used in applies_when`));
    if (when.project_type && !["new", "established"].includes(when.project_type)) say(where, "project_type must be new or established");
    if (when.condition) formula(where, when.condition, anyName);
    (r.show_answers || []).forEach((id) => {
      if (!known.has(id)) say(where, `"${id}" in show_answers is not a question`);
      else if (!known.get(id).label) say(where, `"${id}" is shown on the flag, so it needs a label in questions.yaml`);
      else if (known.get(id).ask_for_each) say(where, `"${id}" can't be used in show_answers, because there can be several answers`);
    });
    (r.show_math || []).forEach((m) => {
      formula(where, m, anyName);
      names(m).filter((id) => known.has(id) && !known.get(id).label).forEach((id) => say(where, `"${id}" is shown in the math, so it needs a label in questions.yaml`));
    });
  }
  return problems;
}
