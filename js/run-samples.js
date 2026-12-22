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
