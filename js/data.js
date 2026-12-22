// Loads the rules files and gets the engine ready.
import { parseYaml } from "./yaml.js";
import { createEngine } from "./engine.js";
import { checkFiles } from "./check-files.js";

export async function loadYaml(file) {
  const response = await fetch(file, { cache: "no-cache" }).catch(() => null);
  if (!response?.ok) throw new Error(`${file} could not be loaded. Check your connection, then reload the page.`);
  return parseYaml(await response.text(), file);
}

export async function loadAll() {
  const [questions, calculations, projectTypes, rules, guides, requests] = await Promise.all(
    ["questions.yaml", "calculations.yaml", "project-types.yaml", "rules.yaml", "guides.yaml", "standard-requests.yaml"].map(loadYaml),
  );
  const data = { questions, calculations, projectTypes, rules, guides, requests };
  const problems = checkFiles(data);
  return { data, problems, engine: problems.length ? null : createEngine(data) };
}

// Today's date where the user is, as 2026-12-22.
export function todayText() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
