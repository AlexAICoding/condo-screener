// Shows answers and calculations the way a person would write them.
import { evaluate, parse, UNKNOWN } from "./expression.js";
import { DONT_KNOW, sentence, state } from "./state.js";

const number = (n, digits = 2) => n.toLocaleString("en-US", { maximumFractionDigits: digits });
export const money = (n) => `$${n.toLocaleString("en-US", Number.isInteger(n) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export function date(text) {
  const [y, m, d] = text.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", { timeZone: "UTC", year: "numeric", month: "long", day: "numeric" });
}

export function answerText(q, value) {
  if (value === undefined) return "Not answered";
  if (value === DONT_KNOW || value === null) return "Don't know";
  if (q.answer_type === "money") return money(value);
  if (q.answer_type === "number") return q.id === "budget_year" ? String(value) : number(value);
  if (q.answer_type === "date") return date(value);
  return q.answer_type === "text" ? value : sentence(value);
}

const calculation = (name) => state.data.calculations.find((c) => c.id === name);

// "money", "count", "ratio" or "percent", worked out from what goes into the formula.
function unit(t) {
  if (t.op === "value") return typeof t.value === "number" ? "plain" : "text";
  if (t.op === "name") {
    const c = calculation(t.name);
    if (c) return unit(parse(c.formula));
    return state.engine.question.get(t.name)?.answer_type === "money" ? "money" : "count";
  }
  if (t.op === "call") return unit(t.args[0]);
  const [a, b] = [unit(t.left), unit(t.right)];
  if (t.op === "/") return a === "money" && b !== "money" ? "money" : b === "plain" ? a : "ratio";
  if (t.op === "*") return a === "ratio" && b === "plain" ? "percent" : a === "plain" ? b : a;
  return a === "plain" ? b : a;
}

// 15.001% must not look like exactly 15%, which could be the limit.
function percent(n) {
  const exact = Math.round(n * 1e6) / 1e6;
  const whole = Math.round(n);
  const hidden = exact !== whole && Math.round(n * 100) / 100 === whole;
  return `${hidden ? `just ${exact > whole ? "over" : "under"} ` : ""}${number(n)}%`;
}

function show(value, kind) {
  if (kind === "money") return money(Math.round(value * 100) / 100);
  if (kind === "ratio") return percent(value * 100);
  if (kind === "percent") return percent(value);
  return number(value);
}

function write(t, values, outer = 0) {
  if (t.op === "value") return number(t.value);
  if (t.op === "name") {
    const c = calculation(t.name);
    if (c) return write(parse(c.formula), values, outer);
    const q = state.engine.question.get(t.name);
    return `${q.label} (${answerText(q, values[t.name])})`;
  }
  if (t.op === "call") return `the smaller of ${t.args.map((a) => write(a, values)).join(" and ")}`;
  // "* 100" only turns a share into a percent, and the answer already shows as one.
  if (t.op === "*" && unit(t) === "percent" && t.right.value === 100) return write(t.left, values, outer);
  const level = t.op === "+" || t.op === "-" ? 1 : 2;
  const sign = { "+": "+", "-": "−", "*": "×", "/": "÷" }[t.op];
  const text = `${write(t.left, values, level)} ${sign} ${write(t.right, values, level + (t.op === "-" || t.op === "/" ? 1 : 0))}`;
  return level < outer ? `(${text})` : text;
}

function worth(source, values, today) {
  const look = (name) => {
    const c = calculation(name);
    if (c) return evaluate(c.formula, look, today);
    return values[name] ?? UNKNOWN;
  };
  const v = evaluate(source, look, today);
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

// The lines of math under a flag, such as "Units 60+ days late (16) ÷ Total units (100) = 16%".
export function mathLines(rule, values, asked, today) {
  const lines = [];
  for (const source of rule.show_math || []) {
    const value = worth(source, values, today);
    if (value === null) continue;
    // A number that was never asked for counts as 0. Showing it would only confuse.
    if (value === 0 && state.engine.questionsIn(source).some((id) => asked[id] !== "yes")) continue;
    const tree = parse(source);
    const c = tree.op === "name" && calculation(tree.name);
    if (tree.op === "name" && !c) lines.push(`${state.engine.question.get(tree.name).label}: ${answerText(state.engine.question.get(tree.name), value)}`);
    else lines.push(`${c ? `${c.label}: ` : ""}${write(tree, values)} = ${show(value, unit(tree))}`);
  }
  const limit = lines.length && rule.limit !== undefined ? limitUnit(parse(rule.flag_when)) : null;
  if (limit) lines.push(`Guideline: ${show(rule.limit, limit)}`);
  return lines;
}

// What kind of number the limit is, taken from the number it is compared with.
function limitUnit(t) {
  if (t.op === "name" || t.op === "value" || t.op === "call") return null;
  const isLimit = (x) => x.op === "name" && x.name === "limit";
  if (isLimit(t.right)) return unit(t.left);
  if (isLimit(t.left)) return unit(t.right);
  return limitUnit(t.left) || limitUnit(t.right);
}
