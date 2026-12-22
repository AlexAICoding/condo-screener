// Screens every made-up project in samples/test-projects.yaml and compares the results with what we expect.
import { AGENCIES } from "./engine.js";

const LIST_NAMES = {
  "special assessment": ["special_assessment_list", "usual_special_assessment"],
  "major expense": ["major_expense_list", "usual_major_expense"],
  "legal case": ["legal_case_list", "usual_legal_case"],
};
const RANK = { none: 0, needs_info: 1, potential: 2, clear: 3 };

export function sampleAnswers(samples, project) {
  const answers = { ...samples.usual_answers, ...project.answers };
  const lists = {};
  for (const [kind, [listName, usual]] of Object.entries(LIST_NAMES)) {
    lists[kind] = (answers[listName] || [{}]).map((x) => ({ ...samples[usual], ...x }));
    delete answers[listName];
  }
  return { answers, lists };
}

export function runSamples(engine, samples) {
  const label = { clear: "clear", potential: "potential", needs_info: "needs info", none: "no flags" };
  const failures = [];
  let count = 0;
  for (const project of samples.projects) {
    const { answers, lists } = sampleAnswers(samples, project);
    Object.keys(project.answers).filter((k) => !engine.question.has(k) && !k.endsWith("_list"))
      .forEach((k) => failures.push(`${project.name}: "${k}" is not a question`));
    const { agencies } = engine.screen(answers, lists, samples.today);
    for (const agency of AGENCIES) {
      count++;
      const r = agencies[agency];
      const got = `${r.type}, ${label[r.overall]}`;
      const want = project.expect[agency].join(", ");
      const shown = r.results.filter((x) => x.rule && x.status === (x.rule.flag_level)
        && !(x.status === "needs_info" && x.missing.length)).map((x) => x.rule.id).sort().join(", ");
      const expected = project.triggers && [...project.triggers[agency]].sort().join(", ");
      if (got !== want) failures.push(`${project.name} (${agency}): got "${got}", expected "${want}"`);
      if (expected !== undefined && expected !== shown) failures.push(`${project.name} (${agency}): showed [${shown}], expected [${expected}]`);
    }
  }
  return { count, failures };
}

// The promise "an unanswered question is never a pass": if any possible answer to a question would
// raise a flag, then leaving that question unanswered must not come back as "No red flags found".
export function checkUnanswered(engine, questions, samples, projects = samples.projects.slice(0, 1)) {
  const failures = [];
  let count = 0;
  // For numbers and dates, try every value the made-up projects use.
  const typed = new Map(questions.map((q) => [q.id, [...new Set([samples.usual_answers, ...samples.projects.map((p) => p.answers)]
    .map((a) => a[q.id]).filter((v) => v !== undefined && v !== null))]]));
  for (const project of projects) {
    const { answers, lists } = sampleAnswers(samples, project);
    for (const q of questions) {
      if (q.ask_for_each) continue;
      const options = q.answer_type === "yes_no" ? ["yes", "no"] : q.choices || typed.get(q.id) || [];
      const overall = (value) => {
        const { agencies } = engine.screen({ ...answers, [q.id]: value }, lists, samples.today);
        return AGENCIES.map((a) => RANK[agencies[a].overall]);
      };
      const blank = overall(null);
      options.forEach((o) => overall(o).forEach((rank, i) => {
        count++;
        if (rank > 0 && blank[i] === 0) failures.push(`${project.name}: "${q.id}" unanswered passes for ${AGENCIES[i]}, but "${o}" would not`);
      }));
    }
  }
  const empty = engine.screen({}, {}, samples.today);
  AGENCIES.forEach((a) => {
    count++;
    if (empty.agencies[a].overall !== "needs_info") failures.push(`A blank form gives "${empty.agencies[a].overall}" for ${a}`);
  });
  return { count, failures };
}

// Hides every answer that wasn't in the documents added, then checks two promises: nothing is asked for that those
// documents couldn't answer, and anything the full answers would flag is flagged or listed as open, never called clear.
const KINDS = ["questionnaire", "form", "budget", "study", "insurance", "flood"];
export function checkDocumentsOnly(engine, questions, samples, coverage, part = 0, parts = 1) {
  const failures = [];
  let count = 0;
  const of = (kind) => coverage(kind === "form" ? { type: "questionnaire", isForm: true } : { type: kind }, questions);
  const sets = Array.from({ length: 2 ** KINDS.length - 1 }, (_, i) => KINDS.filter((_, k) => (i + 1) & (1 << k)))
    .filter((s) => !(s.includes("form") && s.includes("questionnaire")));
  samples.projects.filter((_, i) => i % parts === part).forEach((project) => {
    const { answers, lists } = sampleAnswers(samples, project);
    const full = engine.screen(answers, lists, samples.today);
    for (const kinds of sets) {
      const scope = new Set(kinds.flatMap(of));
      const keep = (set) => Object.fromEntries(Object.entries(set).filter(([id]) => scope.has(id)));
      const known = [keep(answers), Object.fromEntries(Object.entries(lists).map(([k, items]) => [k, items.map(keep)]))];
      const after = engine.screen(...known, samples.today, scope);
      for (const agency of AGENCIES) {
        count++;
        const where = `${project.name}, ${kinds.join(" + ")} (${agency})`;
        const a = after.agencies[agency];
        a.results.filter((r) => r.status === "needs_info").flatMap((r) => r.missing).filter((id) => !scope.has(id))
          .forEach((id) => failures.push(`${where}: asks for "${id}", which isn't in these documents`));
        const open = new Set(a.results.filter((r) => r.rule && r.status !== "no_flag").map((r) => r.rule.id));
        full.agencies[agency].results.filter((r) => r.rule && !["no_flag", "not_known", "needs_info"].includes(r.status) && !open.has(r.rule.id))
          .forEach((r) => failures.push(`${where}: "${r.rule.id}" would be flagged with every answer, but isn't listed as open`));
      }
    }
  });
  return { count, failures };
}
