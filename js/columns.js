// Works out which column of a budget each amount is in, so last year's numbers aren't mistaken for this year's.
// It uses only the headings and where they sit on the page. If more than one column could be right, the user picks.

const MONTH = String.raw`(?:jan|feb|mar|apr|may|june?|july?|aug|sept?|oct|nov|dec)(?:[a-z]*\.?)`;
const HEADING = new RegExp(String.raw`\b(?:20\d\d|budget(?:ed)?|actuals?|audited|unaudited|forecast|projected|estimated?|proposed|adopted|approved|annual|yearly|monthly|total|variance|ytd|per unit)\b|^${MONTH}$`, "i");
const BUDGET = /\b(?:budget(?:ed)?|proposed|adopted|approved)\b/i;
const YEARLY = /\b(?:annual|yearly|total)\b/i;
// Columns that are never the budget for the year.
const OTHER = new RegExp(String.raw`\b(?:actuals?|audited|unaudited|forecast|projected|projection|estimated?|ytd|year[- ]to[- ]date|variance|difference|change|increase|decrease|over|under|monthly|months?|mo|per|prior|previous|last|notes?|quarter|q[1-4])\b|%|^${MONTH}(?:\s+20\d\d)?$`, "i");
const AMOUNT = /^\$?\s*\(?\s*\$?\s*(\d{1,3}(?:,\d{3})+|\d+)(\.\d{1,2})?\s*\)?$/;

// The years in a heading. "2026-27" and "2026/2027" both mean 2026 and 2027.
const yearsIn = (text) => [...new Set([...text.matchAll(/\b(20\d\d)(?:\s?[-–/]\s?(\d\d)(?!\d|[-/]))?/g)]
  .flatMap((m) => (m[2] && Number(m[2]) === (Number(m[1]) + 1) % 100 ? [Number(m[1]), Number(m[1]) + 1] : [Number(m[1])])))];

// Joins pieces that sit close together, such as "$" and the number after it, or the words of one heading.
function cellsOf(row) {
  const cells = [];
  for (const p of row.parts) {
    const last = cells.at(-1);
    if (last && p.x - last.end < p.size * 0.6) { last.text += ` ${p.str.trim()}`; last.end = Math.max(last.end, p.end); }
    else cells.push({ text: p.str.trim(), x: p.x, end: p.end });
  }
  return cells;
}

const overlap = (a, b) => Math.min(a.end, b.end) - Math.max(a.x, b.x);
const isHeading = (cells) => cells.filter((c) => HEADING.test(c.text)).length >= 2
  && !cells.some((c) => AMOUNT.test(c.text) && !/^20\d\d$/.test(c.text));

// Adds a second line of headings, such as "Audited" under "2020".
function addHeadings(columns, cells) {
  for (const c of cells) {
    const under = columns.filter((k) => overlap(k, c) > 0);
    if (under.length > 1) return false;
    if (under.length) Object.assign(under[0], { text: `${under[0].text} ${c.text}`, x: Math.min(under[0].x, c.x), end: Math.max(under[0].end, c.end) });
    else columns.push({ ...c });
  }
  columns.sort((a, b) => a.x - b.x);
  return true;
}

// The column an amount belongs to: the one it lines up with, or else the clearly nearest one.
function columnOf(columns, cell) {
  const [best, second] = columns.map((k) => ({ k, by: overlap(k, cell) })).sort((a, b) => b.by - a.by);
  if (!best) return null;
  if (best.by > 0) return best.k;
  return best.by > -40 && (!second || second.by < best.by * 2 - 5) ? best.k : null;
}

// The one column with the budget for the year, or null when it isn't clear. "years" are the years the budget says it covers.
export function budgetColumn(columns, years) {
  let list = columns.filter((k) => !OTHER.test(k.text) && (BUDGET.test(k.text) || YEARLY.test(k.text) || yearsIn(k.text).length));
  const dated = list.filter((k) => yearsIn(k.text).length);
  if (dated.length) {
    if (years.length) list = dated.filter((k) => yearsIn(k.text).every((y) => years.includes(y)));
    else {
      const latest = Math.max(...columns.flatMap((k) => yearsIn(k.text)));
      list = dated.filter((k) => BUDGET.test(k.text) && yearsIn(k.text).includes(latest));
    }
  }
  if (list.length > 1 && list.filter((k) => BUDGET.test(k.text)).length === 1) list = list.filter((k) => BUDGET.test(k.text));
  return list.length === 1 ? list[0] : null;
}

// For each line that sits under column headings: { amounts: [{ value, column }], right, use }. "right" is
// the column for the budget year, and "use" is the amount in it.
// Lines it can't sort out are left empty.
export function readColumns(pages, years) {
  let columns = null;
  return new Map(pages.map(({ number, rows = [] }) => {
    let lastHeading = -2;
    return [number, rows.map((row, i) => {
      const cells = cellsOf(row);
      if (isHeading(cells)) {
        const joins = columns && lastHeading === i - 1 && rows[i - 1].y - row.y < 25;
        if (!joins) columns = cells.map((c) => ({ ...c }));
        else if (!addHeadings(columns, cells)) columns = null;
        lastHeading = i;
        return null;
      }
      if (!columns) return null;
      const amounts = cells.slice(1).filter((c) => AMOUNT.test(c.text)).map((c) => {
        const [, whole, cents] = c.text.match(AMOUNT);
        return { value: Number(whole.replaceAll(",", "") + (cents || "")), negative: c.text.includes("("), column: columnOf(columns, c) };
      });
      // Two amounts in one column, or one that lines up with nothing, means the headings weren't understood.
      if (!amounts.length || amounts.some((a) => !a.column) || new Set(amounts.map((a) => a.column)).size !== amounts.length) return null;
      const right = budgetColumn(columns, years);
      const use = right && amounts.find((a) => a.column === right);
      return { amounts: amounts.filter((a) => !a.negative), right, use: use && !use.negative ? use : null };
    })];
  }));
}
