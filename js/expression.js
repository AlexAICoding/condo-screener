// Works out the formulas in the rules files, such as "units_late_60 / total_units * 100 > limit".
//
// An unanswered question has no value, so each formula can be read two ways:
//   lowest reading:  every comparison with an unknown is false. True here means "definitely true".
//   highest reading: every comparison with an unknown is true.  True here means "could be true".

export const UNKNOWN = Symbol("unknown");
export const NOT_ASKED = Symbol("not asked");

const FUNCTIONS = { year: 1, months_ago: 1, days_from_now: 1, min: 2 };
const cache = new Map();

export function parse(source) {
  if (cache.has(source)) return cache.get(source);
  const tokens = [];
  const pattern = /\s*(?:('[^']*')|(\d+(?:\.\d+)?)|([a-z][a-z0-9_]*)|(==|!=|<=|>=|[<>+\-*\/(),]))/y;
  let at = 0;
  while (at < source.trimEnd().length) {
    pattern.lastIndex = at;
    const m = pattern.exec(source);
    if (!m) throw new Error(`Can't read this part of a formula: ${source.slice(at)}`);
    at = pattern.lastIndex;
    if (m[1] !== undefined) tokens.push({ type: "text", value: m[1].slice(1, -1) });
    else if (m[2] !== undefined) tokens.push({ type: "number", value: Number(m[2]) });
    else if (m[3] !== undefined) tokens.push({ type: "name", value: m[3] });
    else tokens.push({ type: "sign", value: m[4] });
  }

  let i = 0;
  const is = (...v) => tokens[i] && tokens[i].type !== "text" && v.includes(tokens[i].value);
  const need = (v) => {
    if (!is(v)) throw new Error(`"${v}" is missing in this formula: ${source}`);
    i++;
  };
  const chain = (next, ...signs) => () => {
    let left = next();
    while (is(...signs)) left = { op: tokens[i++].value, left, right: next() };
    return left;
  };
  const single = () => {
    const t = tokens[i++];
    if (!t) throw new Error(`This formula stops too early: ${source}`);
    if (t.type === "text" || t.type === "number") return { op: "value", value: t.value };
    if (t.type === "sign" && t.value === "(") {
      const inner = either();
      need(")");
      return inner;
    }
    if (t.type !== "name" || t.value === "and" || t.value === "or") {
      throw new Error(`"${t.value}" is out of place in this formula: ${source}`);
    }
    if (!is("(")) return { op: "name", name: t.value };
    if (!Object.hasOwn(FUNCTIONS, t.value)) throw new Error(`Unknown function "${t.value}" in this formula: ${source}`);
    i++;
    const args = [either()];
    while (is(",")) { i++; args.push(either()); }
    need(")");
    if (args.length !== FUNCTIONS[t.value]) throw new Error(`"${t.value}" has the wrong number of values in this formula: ${source}`);
    return { op: "call", name: t.value, args };
  };
  const times = chain(single, "*", "/");
  const plus = chain(times, "+", "-");
  const compare = () => {
    const left = plus();
    return is("==", "!=", "<=", ">=", "<", ">") ? { op: tokens[i++].value, left, right: plus() } : left;
  };
  const both = chain(compare, "and");
  const either = chain(both, "or");

  const tree = either();
  if (i < tokens.length) throw new Error(`Extra text at the end of this formula: ${source}`);
  cache.set(source, tree);
  return tree;
}

// Every name used in a formula.
export function namesIn(source) {
  const out = new Set();
  (function walk(t) {
    if (t.op === "name") out.add(t.name);
    [t.left, t.right, ...(t.args || [])].forEach((x) => x && walk(x));
  })(parse(source));
  return [...out];
}

// Every "question == 'choice'" pair in a formula, used to catch misspelled choices.
export function choicesIn(source) {
  const out = [];
  (function walk(t) {
    if ((t.op === "==" || t.op === "!=") && t.left.op === "name" && t.right.op === "value") out.push([t.left.name, t.right.value]);
    [t.left, t.right, ...(t.args || [])].forEach((x) => x && walk(x));
  })(parse(source));
  return out;
}

// lookup(name) gives the value of an answer. highest picks the reading described at the top.
export function evaluate(source, lookup, today, highest = false) {
  const run = (t) => {
    switch (t.op) {
      case "value": return t.value;
      case "name": return t.name === "today" ? today : lookup(t.name);
      case "and": return run(t.left) === true && run(t.right) === true;
      case "or": return run(t.left) === true || run(t.right) === true;
      case "call": return call(t.name, t.args.map(run));
      case "+": case "-": case "*": case "/": return calculate(t.op, run(t.left), run(t.right));
      default: return comparison(t.op, run(t.left), run(t.right));
    }
  };

  const call = (name, args) => {
    if (args.includes(UNKNOWN)) return UNKNOWN;
    if (args.includes(NOT_ASKED)) return NOT_ASKED;
    if (name === "min") return Math.min(...args);
    if (name === "year") return Number(args[0].slice(0, 4));
    if (name === "months_ago") return shiftMonths(today, -args[0]);
    return shiftDays(today, args[0]);
  };

  const comparison = (op, a, b) => {
    if (a === UNKNOWN || b === UNKNOWN) return highest;
    if (a === NOT_ASKED || b === NOT_ASKED) return op === "!=";
    // Rounding keeps tiny computer-math errors from tipping a result that sits exactly on a limit.
    if (typeof a === "number" && typeof b === "number") { a = round(a); b = round(b); }
    if (op === "==") return a === b;
    if (op === "!=") return a !== b;
    if (typeof a !== typeof b) return highest;
    return op === "<" ? a < b : op === ">" ? a > b : op === "<=" ? a <= b : a >= b;
  };

  return run(parse(source));
}

function calculate(op, a, b) {
  if (typeof a !== "number" || typeof b !== "number") return UNKNOWN;
  if (op === "+") return a + b;
  if (op === "-") return a - b;
  if (op === "*") return a * b;
  // Dividing by zero has no answer, so it counts as unknown and never as a pass.
  if (b === 0) return a === 0 ? 0 : UNKNOWN;
  return a / b;
}

const round = (x) => Math.round(x * 1e6) / 1e6;
const asDate = (s) => new Date(`${s}T00:00:00Z`);
const asText = (d) => d.toISOString().slice(0, 10);

export function shiftDays(day, n) {
  const d = asDate(day);
  d.setUTCDate(d.getUTCDate() + n);
  return asText(d);
}

export function shiftMonths(day, n) {
  const d = asDate(day);
  const wanted = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + n);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(wanted, last));
  return asText(d);
}
