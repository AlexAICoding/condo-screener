import { loadAll, loadYaml } from "./data.js";
import { checkDocumentsOnly, checkUnanswered, runSamples } from "./run-samples.js";
import { h } from "./dom.js";
import { coverage, detectType, findAnswers, isRecent } from "./find.js";
import { budgetColumn } from "./columns.js";
import { readPdf } from "./pdf.js";

const out = document.getElementById("out");
const report = (title, count, failures) => h("section", { class: "test" },
  h("h2", {}, title),
  h("p", { class: failures.length ? "level clear" : "level none" }, failures.length ? `${failures.length} need fixing` : `All ${count} passed`),
  failures.length ? h("ul", {}, failures.map((f) => h("li", {}, f))) : null);

// Reads the made-up PDFs and compares what was found with what we expect.
async function documentTests(engine) {
  const tests = await loadYaml("samples/document-tests.yaml");
  const failures = [];
  const compare = (name, type, doc, want) => {
    const got = findAnswers(type, doc, tests.today);
    const list = (x) => [...x].sort().join(", ");
    const found = got.found.map((f) => `${f.key}=${f.value}`);
    if (list(found) !== list(want.found)) failures.push(`${name}: found [${list(found)}], expected [${list(want.found)}]`);
    if (list(got.unclear.map((u) => u.key)) !== list(want.unclear)) failures.push(`${name}: unclear [${list(got.unclear.map((u) => u.key))}], expected [${list(want.unclear)}]`);
    if (list(got.blankPages) !== list(want.blank_pages || [])) failures.push(`${name}: couldn't read pages [${list(got.blankPages)}]`);
    // Every value must be one the question accepts.
    for (const hit of [...got.found, ...got.unclear.flatMap((u) => u.options)]) {
      const q = engine.question.get(hit.id);
      const choices = q?.answer_type === "yes_no" ? ["yes", "no"] : q?.choices;
      if (!q || (choices && !choices.includes(hit.value))) failures.push(`${name}: "${hit.value}" can't be used for "${hit.id}"`);
    }
  };
  for (const t of tests.files) {
    const response = await fetch(`samples/${t.file}`, { cache: "no-cache" });
    const doc = await readPdf(await response.blob());
    const type = detectType(doc.pages);
    if ((type || "nothing") !== (t.detected || t.type)) failures.push(`${t.file}: looks like "${type}", expected "${t.detected || t.type}"`);
    compare(t.file, t.type, doc, t);
  }
  for (const t of tests.wording) compare(t.name, t.type, { pages: [{ number: 1, lines: t.lines, blank: false }], fields: {} }, t);
  for (const { text, recent } of tests.inspection_dates) {
    const got = { true: "yes", false: "no", null: "not used" }[isRecent(text, tests.today)];
    if (got !== recent) failures.push(`Inspection date "${text}": got "${got}", expected "${recent}"`);
  }
  for (const { years, headings, use } of tests.budget_columns) {
    const got = budgetColumn(headings.map((text) => ({ text })), years)?.text || "ask";
    if (got !== use) failures.push(`Budget columns [${headings.join(", ")}]: used "${got}", expected "${use}"`);
  }
  return { count: tests.files.length + tests.wording.length + tests.inspection_dates.length + tests.budget_columns.length, failures };
}

try {
  const [{ data, problems, engine }, samples] = await Promise.all([loadAll(), loadYaml("samples/test-projects.yaml")]);
  const parts = [report("Rules files", data.rules.length + data.questions.length, problems)];
  if (engine) {
    const a = runSamples(engine, samples);
    const b = checkUnanswered(engine, data.questions, samples);
    // Every combination of documents for one in eight projects, to keep this page quick.
    const d = checkDocumentsOnly(engine, data.questions, samples, coverage, 0, 8);
    const c = await documentTests(engine);
    parts.push(report("Made-up projects", a.count, a.failures), report("Unanswered questions never pass", b.count, b.failures), report("Only the added documents are reviewed", d.count, d.failures), report("Reading documents", c.count, c.failures));
  }
  out.replaceChildren(...parts);
} catch (e) {
  out.replaceChildren(h("p", { class: "notice" }, e.message));
}
