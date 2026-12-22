// Runs every check in rules.yaml against a set of answers. No AI: the same answers always give the same result.
import { evaluate, namesIn, UNKNOWN, NOT_ASKED } from "./expression.js";

export const AGENCIES = ["Fannie", "Freddie"];

// Things there can be several of. "gate" is the question that says whether there are any.
export const LISTS = {
  "special assessment": { gate: "special_assessments", name: "sa_purpose" },
  "major expense": { gate: "major_expenses", name: "expense_name" },
  "legal case": { gate: "hoa_litigation", name: "case_about" },
};

const SEVERITY = ["clear", "potential", "needs_info"];
const QUIET = ["note", "watch"];

export function createEngine({ questions, calculations, projectTypes, rules }) {
  const question = new Map(questions.map((q) => [q.id, q]));
  const formula = new Map(calculations.map((c) => [c.id, c.formula]));

  // The questions behind a formula, following calculations down to the answers they use.
  const questionsIn = (source) => {
    const out = new Set();
    for (const name of namesIn(source)) {
      if (formula.has(name)) questionsIn(formula.get(name)).forEach((x) => out.add(x));
      else if (question.has(name)) out.add(name);
    }
    return [...out];
  };

  function reader(values, today, limit) {
    const look = (highest) => function lookup(name) {
      if (name === "limit") return limit;
      if (formula.has(name)) return evaluate(formula.get(name), lookup, today, highest);
      const v = values[name];
      return v === undefined || v === null ? UNKNOWN : v;
    };
    return {
      sure: (source) => evaluate(source, look(false), today, false) === true,
      possible: (source) => evaluate(source, look(true), today, true) === true,
    };
  }

  // Works out which questions are asked, and gives each one a value the formulas can use.
  // With a scope, answers came from documents. A flood policy still counts when nothing says there is a flood zone.
  function fill(answers, start, list, today, scope) {
    const values = { ...start };
    const asked = {};
    const read = reader(values, today);
    for (const q of list) {
      const given = scope && answers[q.id] !== undefined && answers[q.id] !== null;
      if (!q.ask_when || read.sure(q.ask_when) || (given && read.possible(q.ask_when))) {
        asked[q.id] = "yes";
        values[q.id] = answers[q.id] ?? null;
      } else if (read.possible(q.ask_when)) {
        asked[q.id] = "maybe";
        values[q.id] = null;
      } else {
        asked[q.id] = "no";
        values[q.id] = q.answer_type === "number" || q.answer_type === "money" ? 0 : NOT_ASKED;
      }
    }
    return { values, asked };
  }

  const mainQuestions = questions.filter((q) => !q.ask_for_each);

  // answers: { question_id: value }, with null for "Don't know".
  // lists:   { "special assessment": [ { question_id: value } ] }
  function prepare(answers, lists, today, scope) {
    const main = fill(answers, {}, mainQuestions, today, scope);
    const items = {};
    for (const [kind, { gate }] of Object.entries(LISTS)) {
      if (main.values[gate] !== "yes") { items[kind] = []; continue; }
      const each = questions.filter((q) => q.ask_for_each === kind);
      const entered = lists[kind] && lists[kind].length ? lists[kind] : [{}];
      items[kind] = entered.map((entry) => fill(entry, main.values, each, today, scope));
    }
    return { main, items };
  }

  function projectType(spec, values, today, scope) {
    const read = reader(values, today);
    const { waiver, established } = spec;
    const waived = waiver.any_of.filter((t) => read.sure(t.when));
    const blocked = waiver.unless.some((t) => read.sure(t.when));
    const mayBlock = waiver.unless.some((t) => read.possible(t.when));
    const failed = established.all_of.filter((t) => !read.possible(t.when));
    const open = established.all_of.filter((t) => read.possible(t.when) && !read.sure(t.when));
    const missing = (tests) => [...new Set(tests.flatMap((t) => questionsIn(t.when)).filter((id) => values[id] === null))];

    if (waived.length && !mayBlock) return { type: "waived", reasons: waived.map((t) => t.reason), section: waiver.guide_section, missing: [] };
    const mayBeWaived = !blocked && waiver.any_of.some((t) => read.possible(t.when));
    const waiverMissing = mayBeWaived ? missing([...waiver.any_of.filter((t) => read.possible(t.when)), ...waiver.unless]) : [];
    // If only another document could settle the waiver, keep going as if the review isn't waived, and say so.
    if (mayBeWaived && !(scope && waiverMissing.every((id) => !scope.has(id)))) return { type: "unknown", reasons: [], section: waiver.guide_section, missing: waiverMissing };
    const kind = settled();
    return mayBeWaived ? { ...kind, mayBeWaived: waiver.any_of.filter((t) => read.possible(t.when)).map((t) => t.reason) } : kind;

    function settled() {
      const section = established.guide_section;
      // One definite "no" is enough to make the project new, whatever the open answers turn out to be.
      if (failed.length) return { type: "new", reasons: failed.map((t) => t.reason), section, missing: [] };
      if (open.length) return { type: "unknown", reasons: [], section, missing: missing(open) };
      return { type: "established", reasons: established.all_of.map((t) => t.reason), section, missing: [] };
    }
  }

  // A rule can't apply when this returns false. "maybe" means it depends on something unanswered.
  function applies(rule, type, read, units) {
    if (type === "waived" && rule.runs_if_waived !== "yes") return false;
    const when = rule.applies_when || {};
    if (typeof units === "number") {
      if (when.min_units !== undefined && units < when.min_units) return false;
      if (when.max_units !== undefined && units > when.max_units) return false;
    }
    if (when.condition && !read.possible(when.condition)) return false;
    if (when.project_type && type !== "unknown" && type !== when.project_type) return false;
    const unsure = (typeof units !== "number" && (when.min_units !== undefined || when.max_units !== undefined))
      || (when.condition && !read.sure(when.condition))
      || (when.project_type && type === "unknown");
    return unsure ? "maybe" : true;
  }

  const levelOn = (rule, today) =>
    rule.effective_date && rule.effective_date > today && rule.goes_by_application_date !== "yes" ? "watch" : rule.flag_level;

  // The unanswered questions behind an open check. A question that isn't showing yet points to the one that leads to it.
  function openQuestions(ids, scope) {
    const out = new Set();
    (function add(list) {
      for (const id of list) {
        if (scope.values[id] !== null) continue;
        if (scope.asked[id] === "maybe") add(questionsIn(question.get(id).ask_when));
        else out.add(id);
      }
    })(ids);
    return [...out];
  }

  function screenAgency(agency, prepared, today, covered) {
    const { main, items } = prepared;
    const kind = projectType(projectTypes.find((p) => p.agency === agency), main.values, today, covered);
    const units = main.values.total_units;
    const results = [];

    if (kind.type === "unknown") {
      results.push({ status: "needs_info", rule: null, missing: openQuestions(kind.missing, main) });
    }

    for (const rule of rules) {
      if (rule.agency !== agency && rule.agency !== "Both") continue;
      const level = levelOn(rule, today);
      let scopes = [main];
      if (rule.check_each) {
        const { gate } = LISTS[rule.check_each];
        if (main.values[gate] === null) {
          if (applies(rule, kind.type, reader(main.values, today), units)) {
            results.push({ status: "needs_info", rule, missing: openQuestions([gate], main) });
          }
          continue;
        }
        // Knowing there are none settles the rule.
        if (main.values[gate] === "no" && applies(rule, kind.type, reader(main.values, today), units)) results.push({ status: "no_flag", rule, missing: [] });
        scopes = items[rule.check_each].map((s) => ({ values: s.values, asked: { ...main.asked, ...s.asked } }));
      }

      scopes.forEach((scope, index) => {
        const read = reader(scope.values, today, rule.limit);
        const fits = applies(rule, kind.type, read, units);
        if (!fits) return;
        const item = rule.check_each ? index : undefined;
        const condition = rule.applies_when?.condition;
        const quiet = QUIET.includes(level) && rule.must_answer !== "yes";
        const missing = () => {
          const ids = [...questionsIn(rule.flag_when), ...(condition ? questionsIn(condition) : []), ...(rule.must_answer === "yes" ? rule.questions : [])];
          if (rule.applies_when?.min_units !== undefined || rule.applies_when?.max_units !== undefined) ids.push("total_units");
          if (rule.applies_when?.project_type) ids.push(...kind.missing);
          return openQuestions([...new Set(ids)], scope);
        };
        // While the review may still turn out to be waived, some flags might not apply.
        const mayApply = (kind.type === "unknown" || Boolean(kind.mayBeWaived)) && rule.runs_if_waived !== "yes";

        if (fits === true && read.sure(rule.flag_when)) {
          results.push({ status: level, rule, item, mayApply, missing: level === "needs_info" ? missing() : [], sure: true });
        } else if (!quiet && read.possible(rule.flag_when)) {
          // The rest of the answer would be in a document that wasn't added, but what is known already looks like a problem.
          if (covered && rule.partial_when && read.sure(rule.partial_when)) results.push({ status: "potential", rule, item, mayApply, partial: true, missing: [] });
          results.push({ status: "needs_info", rule, item, missing: missing() });
          return;
        } else if (!(rule.must_answer === "yes" && rule.questions.some((id) => scope.values[id] === null))) {
          results.push({ status: quiet && read.possible(rule.flag_when) ? "not_known" : "no_flag", rule, item, missing: [] });
          return;
        }
        if (rule.must_answer === "yes" && rule.questions.some((id) => scope.values[id] === null)) {
          results.push({ status: "needs_info", rule, item, missing: missing() });
        }
      });
    }

    const inScope = covered ? withinScope(results, covered) : results;
    const overall = SEVERITY.find((s) => inScope.some((r) => r.status === s)) || "none";
    return { agency, ...kind, overall, results: inScope };
  }

  // Keeps "Needs more information" for what the added documents should have answered. The rest is listed as not checked.
  function withinScope(results, scope) {
    return results.map((r) => {
      if (r.status !== "needs_info" || !r.missing.length) return r;
      const missing = r.missing.filter((id) => scope.has(id));
      if (missing.length || r.sure) return { ...r, missing };
      return { ...r, status: "not_checked" };
    });
  }

  // scope: the questions the added documents can answer. Leave it out to screen a full set of answers.
  function screen(answers, lists, today, scope) {
    const prepared = prepare(answers, lists, today, scope);
    return { ...prepared, agencies: Object.fromEntries(AGENCIES.map((a) => [a, screenAgency(a, prepared, today, scope)])) };
  }

  // Questions that can still affect a result. Once both reviews may be waived, most can be skipped.
  function neededQuestions(screened) {
    const types = AGENCIES.map((a) => screened.agencies[a].type);
    if (types.some((t) => t !== "waived")) return null;
    const need = new Set();
    const add = (ids) => ids.forEach((id) => {
      if (need.has(id)) return;
      need.add(id);
      const q = question.get(id);
      if (q.ask_when) add(questionsIn(q.ask_when));
    });
    projectTypes.forEach((p) => [...p.waiver.any_of, ...p.waiver.unless].forEach((t) => add(questionsIn(t.when))));
    rules.filter((r) => r.runs_if_waived === "yes").forEach((r) => add([
      ...r.questions, ...questionsIn(r.flag_when), ...(r.applies_when?.condition ? questionsIn(r.applies_when.condition) : []),
    ]));
    add(["total_units"]);
    return need;
  }

  const holds = (source, values, today) => reader(values, today).sure(source);

  return { screen, neededQuestions, questionsIn, question, holds };
}
