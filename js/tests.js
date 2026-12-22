import { loadAll, loadYaml } from "./data.js";
import { checkUnanswered, runSamples } from "./run-samples.js";
import { h } from "./dom.js";

const out = document.getElementById("out");
const report = (title, count, failures) => h("section", { class: "test" },
  h("h2", {}, title),
  h("p", { class: failures.length ? "level clear" : "level none" }, failures.length ? `${failures.length} need fixing` : `All ${count} passed`),
  failures.length ? h("ul", {}, failures.map((f) => h("li", {}, f))) : null);

try {
  const [{ data, problems, engine }, samples] = await Promise.all([loadAll(), loadYaml("samples/test-projects.yaml")]);
  const parts = [report("Rules files", data.rules.length + data.questions.length, problems)];
  if (engine) {
    const a = runSamples(engine, samples);
    const b = checkUnanswered(engine, data.questions, samples);
    parts.push(report("Made-up projects", a.count, a.failures), report("Unanswered questions never pass", b.count, b.failures));
  }
  out.replaceChildren(...parts);
} catch (e) {
  out.replaceChildren(h("p", { class: "notice" }, e.message));
}
