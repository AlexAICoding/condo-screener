// Looks for answers in a document with fixed search patterns. No AI: it only recognizes the wording listed here.
// Anything it isn't sure about is left for the user.
import { shiftMonths } from "./expression.js";
import { BOXES, FOOTER } from "./form-1076-map.js";
import { readColumns } from "./columns.js";

export const DOCUMENTS = [
  { type: "questionnaire", name: "Condo questionnaire" },
  { type: "budget", name: "HOA budget" },
  { type: "study", name: "Reserve study" },
  { type: "insurance", name: "Master insurance" },
  { type: "flood", name: "Flood policy" },
];

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const DATE = String.raw`(?:\d{4}-\d{2}-\d{2}|\d{1,2}[\/.-]\d{1,2}[\/.-](?:\d{4}|\d{2})(?!\d)|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4})`;

export function readDate(text) {
  const t = text.trim().toLowerCase();
  let y, m, d, p;
  if ((p = t.match(/^(\d{4})-(\d{2})-(\d{2})$/))) [y, m, d] = p.slice(1).map(Number);
  else if ((p = t.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4}|\d{2})$/))) [m, d, y] = p.slice(1).map(Number);
  else if ((p = t.match(/^([a-z]{3})[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/))) [m, d, y] = [MONTHS.findIndex((x) => x.startsWith(p[1])) + 1, Number(p[2]), Number(p[3])];
  else return null;
  if (y < 100) y += 2000;
  const real = new Date(Date.UTC(y, m - 1, d));
  if (y < 1950 || y > 2100 || real.getUTCMonth() !== m - 1 || real.getUTCDate() !== d) return null;
  return real.toISOString().slice(0, 10);
}

const readNumber = (text) => {
  const t = text.replace(/[$,\s]/g, "");
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : null;
};

// Every number in some text, leaving out percentages, dates and numbers inside brackets.
function numbers(text, money) {
  const clean = text.replace(new RegExp(DATE, "gi"), " ").replace(/\([^)]*\)/g, " ");
  return [...clean.matchAll(/(\$?)\s?(?<![\d.,])(\d{1,3}(?:,\d{3})+|\d+)(\.\d{1,2})?(?![\d,.]*\d)(\s?%)?/g)]
    .filter((m) => !m[4])
    .filter((m) => !money || m[1] || m[2].includes(",") || m[3] || Number(m[2]) === 0 || Number(m[2]) >= 1000)
    .map((m) => Number(m[2].replaceAll(",", "") + (m[3] || "")));
}

// ---------- Search patterns ----------
// "before" is the wording that comes ahead of a number or date. "says" fills in a fixed answer when the wording appears.

// Income that may or may not be part of regular dues. It is never an answer by itself.
const MORE_DUES = "more_dues";

const PATTERNS = {
  questionnaire: [
    { id: "total_units", kind: "number", before: /total (?:number of )?units(?: in (?:the )?(?:entire )?(?:project|association|community))?(?!\s*(?:sold|under|owned|rented|being|to\b|planned|leased))/i },
    { id: "units_sold", kind: "number", before: /units sold(?: and closed)?(?! or under)/i },
    { id: "units_owner_occupied", kind: "number", before: /(?:owner[- ]occup\w+|primary residences?)(?: units)?/i },
    { id: "units_second_home", kind: "number", before: /second[- ]homes?(?: owners| units)?/i },
    { id: "units_investor", kind: "number", before: /investor(?:[- ]owned| owners| units)*/i },
    { id: "units_hoa_owned", kind: "number", before: /units owned by the (?:hoa|association)/i },
    { id: "units_late_60", kind: "number", before: /60 (?:or more|\+|plus)?\s*days (?:or more )?(?:late|delinquent|past due)[^\d]*/i },
    { id: "reserve_balance", kind: "money", before: /reserve (?:account )?balance(?:\(s\))?/i },
    { id: "form_date", kind: "date", before: /date completed|completed on|date prepared/i },
  ],
  budget: [
    { id: "budget_dues_income", kind: "money", yearly: true, before: /^(?:\d+\s+)?(?:total |regular |annual |hoa |owner |member |unit |association )*(?:assessments?|dues|maintenance fees|common charges)(?: income| revenue| fees)?(?=\s*(?:[.:$\d]|$))/i },
    // In the expenses, "maintenance" is a cost. These two only count among the income lines.
    { id: "budget_dues_income", kind: "money", yearly: true, income: true, before: /^(?:\d+\s+)?(?:(?:residential|unit|owner|member|homeowner|common|regular|annual|hoa)s? )*maintenance(?! fees\s*(?:[.:$\d]|$))(?: (?:fees?|charges?|income|assessments?|dues))*(?:\s*[-–—:(]+\s*(?:residential|unit|owner|homeowner|member)s?(?: units?| owners?)?\)?)?(?=\s*(?:[.:$\d]|$))/i },
    { id: MORE_DUES, kind: "money", yearly: true, income: true, before: /^(?:\d+\s+)?(?:(?:operating|commercial)(?: units?)? (?:assessments?|maintenance|dues)|(?:maintenance|assessments?|dues)\s*[-–—:(]+\s*commercial(?: units?)?\)?)(?: income| fees?| charges?)?(?=\s*(?:[.:$\d]|$))/i },
    { id: "budget_reserves", kind: "money", yearly: true, before: /(?:reserve (?:contributions?|funding|transfers?|allocation|deposits?)|(?:transfers?|contributions?) to (?:the )?reserves?(?: fund)?|^(?:\d+\s+)?replacement reserves?)/i },
    { id: "budget_total_income", kind: "money", yearly: true, before: /total (?:operating )?(?:income|revenues?)/i },
    { id: "budget_adopted", says: "proposed or draft", when: /\b(?:proposed|draft)\b(?=.*budget)|budget.*\b(?:proposed|draft)\b/i },
    { id: "budget_adopted", says: "adopted", when: /\b(?:adopted|approved)\b(?=.*(?:budget|board))|(?:budget|board).*\b(?:adopted|approved)\b/i },
    { id: "budget_special_assessment", says: "yes", when: /special assessments?\b/i, confirm: true, caution: "The words “special assessment” appear. Make sure the budget really has one." },
  ],
  study: [
    { id: "study_date", kind: "date", before: /(?:report|study|update|revision) date|date of (?:report|study|update)|date prepared|prepared on/i },
    { id: "study_recommended", kind: "money", yearly: true, before: /recommended (?:annual |yearly |reserve )*(?:contribution|funding|allocation)/i, caution: "Make sure this is for the same year as the budget." },
    { id: "study_baseline", says: "yes", when: /baseline funding/i, confirm: true, caution: "The words “baseline funding” appear. Make sure it is the method this study uses, not only a definition." },
  ],
  insurance: [
    { id: "replacement_proof", says: "GRC or ERC", when: /(?:guaranteed|extended) replacement cost/i, confirm: true, caution: "Make sure it is included, not only mentioned." },
    { id: "master_coverage", kind: "money", before: /(?:blanket |total )*(?:building|property)s?(?: coverage| limit| amount)+|blanket (?:building|limit)/i, caution: "If buildings are listed separately, add them up." },
    { id: "special_form", says: "yes", when: /special (?:causes? of loss|form)/i },
    { id: "unit_deductible", kind: "money", before: /per[- ]unit (?:water )?(?:damage )?deductible/i },
    { id: "largest_deductible", kind: "money", before: /(?<!per[- ]unit )(?<!per[- ]unit water )(?<!per[- ]unit water damage )deductible/i, caution: "Use the largest one on the policy. If it's a percentage, enter the dollar amount." },
    { id: "liability_limit", kind: "money", before: /each occurrence|general liability(?: limit)?/i },
    { id: "liability_separation", says: "yes", when: /separation of insureds|severability of interests?/i },
    { id: "fidelity_amount", kind: "money", before: /(?:fidelity(?: bond)?|crime|employee (?:dishonesty|theft))(?: coverage| limit| bond)?/i },
  ],
  flood: [
    { id: "flood_coverage", kind: "money", before: /building (?:coverage|limit)/i },
    { id: "flood_building_cost", kind: "money", before: /replacement cost(?: value)?/i },
    { id: "flood_building_units", kind: "number", before: /number of (?:residential )?units/i },
    { id: "flood_deductible", kind: "money", before: /deductible/i },
  ],
};

const quoteOf = (line) => {
  const t = line.replace(/\s+/g, " ");
  return t.length > 90 ? `${t.slice(0, 90)}…` : t;
};

// "No special assessments" or "not yet approved" must not be read as a yes.
const DENIED = /\b(?:no|not|none|never|without|exclud\w*|n\/a|to be|will be|pending|subject to|if)\b/i;
const MONTHLY = /\bmonthly\b|\bper month\b|\/\s?mo\b/i;

const dollars = (n) => `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

// The lines of a budget that list income: under an income heading, or above the total when there are no headings.
function incomeLines(pages) {
  const all = pages.flatMap((p) => p.lines.map((text, i) => ({ text: text.trim(), key: `${p.number}/${i}` })));
  const heading = (word) => new RegExp(`^(?:(?:operating|annual|budgeted|total|hoa|association) )?(?:${word})(?: \\(?continued\\)?)?:?(?:\\s{2,}.*)?$`, "i");
  const [starts, stops] = [heading("income|revenues?|receipts"), heading("expenses?|expenditures?|costs|disbursements")];
  const total = /^total .*(?:income|revenues?|receipts)/i;
  const headed = all.some((l) => starts.test(l.text) && !total.test(l.text));
  const out = new Set();
  let inside = !headed;
  for (const { text, key } of all) {
    if (total.test(text) || stops.test(text) || /^total .*(?:expenses?|expenditures?)/i.test(text)) inside = false;
    else if (starts.test(text)) inside = true;
    else if (inside) out.add(key);
  }
  return out;
}

// "Operating assessment" and commercial dues may or may not be regular dues. Next to other dues, the user picks. Alone, they are the dues.
function addMoreDues(hits) {
  const more = hits.filter((h) => h.id === MORE_DUES && h.value > 0);
  const dues = hits.filter((h) => h.id === "budget_dues_income");
  const rest = hits.filter((h) => h.id !== MORE_DUES);
  if (!more.length) return rest;
  if (!dues.length) return [...rest, ...more.map((h) => ({ ...h, id: "budget_dues_income" }))];
  const names = [...new Set(more.map((h) => `“${h.name}”`))].join(" and ");
  const caution = `The budget also lists ${names}. Pick whether it counts as regular dues.`;
  dues.forEach((h) => Object.assign(h, { caution, confirm: true }));
  // Only add them up when every row has one clear amount.
  if (dues.length > 1 || new Set(more.map((h) => h.name)).size < more.length) return rest;
  const [base] = dues;
  return [...rest, { ...base, value: Math.round((base.value + more.reduce((sum, h) => sum + h.value, 0)) * 100) / 100, quote: [base, ...more].map((h) => `${h.name} ${dollars(h.value)}`).join(" plus ") }];
}

// Whether the budget has any line for reserves. "No" needs a complete budget that never mentions them.
const RESERVES = /reserve|(?:replacement|sinking|capital) funds?\b|capital (?:improvement|replacement|contribution)/i;
function reserveLine(pages, hits) {
  const line = hits.find((h) => h.id === "budget_reserves");
  if (line) return [{ id: "budget_reserve_line", value: "yes", quote: line.name || line.quote, page: line.page }];
  const complete = hits.some((h) => h.id === "budget_shows_both") && !pages.some((p) => p.blank);
  if (!complete || pages.some((p) => p.lines.some((l) => RESERVES.test(l)))) return [];
  return [{ id: "budget_reserve_line", value: "no", quote: "No line mentions reserves", page: hits.find((h) => h.id === "budget_shows_both").page }];
}

// "columns" says which column each amount is in, for budgets that show several years side by side.
function search(pages, patterns, columns, mentions = []) {
  const hits = [];
  const income = columns && incomeLines(pages);
  for (const { number: page, lines } of pages) {
    for (const [i, line] of lines.entries()) {
      for (const p of patterns) {
        if (p.says) {
          const m = line.match(p.when);
          if (m && !DENIED.test(line)) hits.push({ id: p.id, value: p.says, quote: quoteOf(m[0].length > 6 ? m[0] : line), page, caution: p.caution, confirm: p.confirm });
          continue;
        }
        const m = line.match(p.before);
        if (!m || (p.income && !income?.has(`${page}/${i}`))) continue;
        // The questions ask for yearly amounts, so a monthly one would be wrong.
        if (p.yearly && MONTHLY.test(line)) continue;
        const rest = line.slice(m.index + m[0].length);
        const values = p.kind === "date"
          ? (rest.match(new RegExp(DATE, "gi")) || []).map(readDate).filter(Boolean)
          : numbers(rest, p.kind === "money").filter((n) => p.kind === "money" || Number.isInteger(n));
        const name = quoteOf(m[0].trim());
        const several = "Pick the one for the budget year.";
        const table = p.yearly && columns?.get(page)?.[i];
        if (table) {
          const same = new Set(table.amounts.map((a) => a.column.text)).size < table.amounts.length;
          const quote = (a) => `${name} ${dollars(a.value)}, in the ${a.column.text} column${same ? `, amount ${table.amounts.indexOf(a) + 1} of ${table.amounts.length} on the row` : ""}`;
          if (table.use) hits.push({ id: p.id, name, value: table.use.value, quote: quote(table.use), page, caution: p.caution, confirm: p.confirm });
          else if (table.right) mentions.push(`“${name}” has no amount the tool can use in the ${table.right.text} column. Amounts for other years weren't used.`);
          else table.amounts.forEach((a) => hits.push({ id: p.id, name, value: a.value, quote: quote(a), page, caution: several, confirm: true }));
          continue;
        }
        if (p.yearly && new Set(values).size > 1) {
          values.forEach((value, n) => hits.push({ id: p.id, name, value, quote: `${name} ${dollars(value)}, amount ${n + 1} of ${values.length} on the row`, page, caution: several, confirm: true }));
          continue;
        }
        // Quote only the matched wording and what follows it, so nearby names aren't copied.
        for (const value of values) hits.push({ id: p.id, name, value, quote: quoteOf(line.slice(m.index)), page, caution: p.caution, confirm: p.confirm });
      }
    }
  }
  return hits;
}

// Two dates joined by a dash or "to", such as a policy period or a fiscal year.
function periods(pages, near) {
  const range = new RegExp(`(${DATE})\\s*(?:-|–|—|to|through|thru|until)?\\s*(${DATE})`, "i");
  const out = [];
  for (const { number: page, lines } of pages) {
    lines.forEach((line, i) => {
      const m = line.match(range);
      if (!m || !near.test(`${lines[i - 1] || ""} ${line}`)) return;
      const [start, end] = [readDate(m[1]), readDate(m[2])];
      if (start && end && start < end && end <= shiftMonths(start, 37)) out.push({ start, end, page, quote: quoteOf(m[0]) });
    });
  }
  return out;
}

const EXTRA = {
  questionnaire: (pages) => {
    const all = pages.flatMap((p) => p.lines).join("\n");
    const page = 1;
    if (/estoppel/i.test(all)) return [{ id: "form_type", value: "estoppel letter", quote: "Estoppel", page }];
    if (/resale certificate/i.test(all)) return [{ id: "form_type", value: "resale certificate", quote: "Resale certificate", page }];
    if (/(?:limited|streamlined)(?: review)? questionnaire/i.test(all)) return [{ id: "form_type", value: "limited or streamlined questionnaire", quote: all.match(/(?:limited|streamlined)(?: review)? questionnaire/i)[0], page }];
    return [];
  },
  budget: (pages) => {
    const hits = [];
    for (const p of periods(pages, /budget|fiscal|period|year/i)) {
      hits.push({ id: "budget_period", value: "fiscal year", quote: p.quote, page: p.page }, { id: "budget_start", value: p.start, quote: p.quote, page: p.page }, { id: "budget_end", value: p.end, quote: p.quote, page: p.page });
    }
    if (!hits.length) {
      // Only a year in the title, such as "2026 Operating Budget". A line that names two years stays a question.
      for (const { number: page, lines } of pages) {
        for (const line of lines) {
          const m = line.match(/\b(20\d\d)\b(?=[^\d]*budget)|budget[^\d]*\b(20\d\d)\b/i);
          if (!m) continue;
          for (const y of new Set(line.match(/\b20\d\d\b/g))) hits.push({ id: "budget_year", value: Number(y), quote: quoteOf(m[0]), page });
        }
      }
      if (hits.length) hits.push({ id: "budget_period", value: "calendar year", quote: hits[0].quote, page: hits[0].page, note: "Only a year was found, so the budget is treated as a calendar year." });
    }
    const line = (re) => pages.flatMap((p) => p.lines.map((text) => ({ text, page: p.number }))).find((l) => re.test(l.text));
    const [income, costs] = [line(/total (?:operating )?(?:income|revenues?)/i), line(/total (?:operating )?(?:expenses?|expenditures?)/i)];
    if (income && costs) hits.push({ id: "budget_shows_both", value: "yes", quote: "Total income and total expenses", page: income.page });
    return hits;
  },
  study: (pages) => (/reserve (?:study|fund study|analysis)/i.test(pages.flatMap((p) => p.lines).join("\n")) ? [{ id: "reserve_study", value: "yes", quote: "Reserve study", page: 1 }] : []),
  insurance: (pages) => periods(pages, /policy|period|effective|term|eff/i).flatMap((p) => [
    { id: "master_policy_start", value: p.start, quote: p.quote, page: p.page, caution: "Make sure these dates are for the property policy." },
    { id: "master_policy_end", value: p.end, quote: p.quote, page: p.page, caution: "Make sure these dates are for the property policy." },
  ]),
  flood: (pages) => (/flood/i.test(pages.flatMap((p) => p.lines).join("\n")) ? [{ id: "flood_policy", value: "yes", quote: "Flood", page: 1, caution: "Make sure it covers the building the unit is in." }] : []),
};

// ---------- Form 1076 saved or printed as a flat copy ----------

const EMPTY_BOX = /^[❒❏❑☐□]$/;
const single = (p) => [...p.str.trim()].length === 1;
const officialPage = (page) => {
  const n = Number(page.lines.join("\n").match(/Form 476\s*Page\s*(\d)/)?.[1]);
  return BOXES[n] ? n : null;
};

// Finds the answers by where they sit on the page. A page that doesn't line up with the official form isn't read.
export function readFlatForm(pages) {
  const fields = {};
  const unread = [];
  const checks = []; // Every check box, with the symbols printed inside it
  for (const page of pages) {
    const official = officialPage(page);
    if (!official) continue;
    const pieces = page.pieces || [];
    const footer = pieces.find((p) => p.str.trim() === FOOTER.text && p.width);
    const views = [{ scale: 1, dx: 0, dy: 0 }];
    if (footer) {
      const scale = footer.width / FOOTER.width;
      views.unshift({ scale, dx: footer.x - FOOTER.x(official) * scale, dy: footer.y - FOOTER.y * scale });
    }
    const inside = (v, [, , left, bottom, right, top], by) => pieces.filter((p) => {
      const [x, y] = [(p.x - v.dx) / v.scale, (p.y - v.dy) / v.scale];
      return x >= left - by && x <= right && y >= bottom - by && y <= top;
    });
    // The form's own printed squares show whether the page lines up.
    const squares = BOXES[official].filter((b) => b[1] !== null);
    const view = views.find((v) => squares.filter((b) => inside(v, b, 2).some(single)).length >= squares.length * 0.8);
    if (!view) { unread.push(page.number); continue; }
    for (const box of BOXES[official]) {
      const [name, value] = box;
      const here = inside(view, box, 2);
      if (value !== null) checks.push({ name, value, page: page.number, symbols: here.filter(single).map((p) => p.str.trim()) });
      else if (here.length) fields[name] = { value: here.sort((a, b) => b.y - a.y || a.x - b.x).map((p) => p.str.trim()).join(" "), page: page.number };
    }
  }

  // Printers save the empty square as different characters. It is the one found in most of the boxes. Anything else is a check mark.
  const seen = new Map();
  for (const c of checks) for (const s of new Set(c.symbols)) seen.set(s, (seen.get(s) || 0) + 1);
  const [square] = [...seen].sort((a, b) => b[1] - a[1])[0] || [];
  const marked = {};
  let ticks = 0;
  for (const { name, value, page, symbols } of checks) {
    if (!symbols.some((s) => s !== square && !EMPTY_BOX.test(s))) continue;
    ticks++;
    (marked[name] ??= []).push({ value, page });
  }
  const conflicts = [];
  for (const [name, list] of Object.entries(marked)) {
    if (list.length === 1) fields[name] = list[0];
    else conflicts.push({ name, values: list.map((x) => x.value), page: list[0].page });
  }
  return { fields, conflicts, unread, ticks };
}

// ---------- Form 1076, box by box ----------

// Whether a date is within the last 3 years. Forms often give only a year, or a month and year. If the 3-year limit
// falls inside that month or year, or the text isn't a past date, the answer is null.
export function isRecent(text, today) {
  const t = text.trim();
  const limit = shiftMonths(today, -36);
  const full = readDate(t);
  if (full) return full > today ? null : full >= limit;
  const slash = t.match(/^(\d{1,2})[\/-](20\d\d)$/);
  const words = t.match(/^([a-z]{3,9})\.?,?\s+(20\d\d)$/i);
  const month = slash ? Number(slash[1]) : words ? MONTHS.findIndex((m) => m.startsWith(words[1].toLowerCase())) + 1 : 0;
  const part = /^20\d\d$/.test(t) ? t : month >= 1 && month <= 12 ? `${(slash || words)[2]}-${String(month).padStart(2, "0")}` : null;
  if (!part || part > today.slice(0, part.length) || part === limit.slice(0, part.length)) return null;
  return part > limit.slice(0, part.length);
}

export function readForm1076(fields, today, firstPage = true) {
  const hits = [];
  const mentions = [];
  const get = (name) => fields[name]?.value;
  const add = (id, value, name, line, extra = {}) => {
    if (value !== null && value !== undefined) hits.push({ id, value, quote: `Form 1076, ${line}`, page: fields[name].page, ...extra });
  };
  const num = (id, name, line, extra) => { if (get(name)) add(id, readNumber(get(name)), name, line, extra); };
  const yesNo = (id, name, line, extra) => { if (/^(yes|no)$/i.test(get(name) || "")) add(id, get(name).toLowerCase(), name, line, extra); };
  const only = (answer, id, value, name, line, extra) => { if (new RegExp(`^${answer}$`, "i").test(get(name) || "")) add(id, value, name, line, extra); };

  hits.push({ id: "form_type", value: "Form 1076", quote: "Form 1076", page: 1 });

  if (get("8a")) mentions.push("Line I.8a is checked: hotel-type activity, rental pooling or limits on living in the unit. The lender will look closely at whether this is a condotel.");
  // Line I.8 says "Check all that apply", so on a form that was filled in, a box left empty means no.
  const filled = firstPage && ["Group1", "5", "21", "23", "45", "51", "61", "71"].some(get);
  const apply = (id, name, line, extra) => {
    if (get(name)) add(id, "yes", name, line, extra);
    else if (filled) hits.push({ id, value: "no", quote: `Form 1076, ${line}: box not checked`, page: 1 });
  };
  if (get("8a")) for (const value of ["mandatory", "voluntary", "none"]) add("rental_pool", value, "8a", "I.8a");
  else if (filled) for (const [id, value] of [["rental_pool", "none"], ["occupancy_limits", "no"], ["hotel_services", "no"]]) hits.push({ id, value, quote: "Form 1076, I.8a: box not checked", page: 1 });
  apply("resale_restrictions", "8b", "I.8b");
  apply("manufactured_homes", "8c", "I.8c");
  apply("mandatory_membership", "8d", "I.8d", { caution: "This question is only about amenities an outside party owns." });
  apply("hoa_other_income", "8e", "I.8e");
  apply("continuing_care", "8f", "I.8f");

  yesNo("project_complete", "Group1", "II.1");
  yesNo("more_phases", "2", "II.1a");
  // Lines a to f are only for projects that aren't finished.
  if (!get("2")) only("yes", "more_phases", "no", "Group1", "II.1", { caution: "The form says every phase is complete." });
  yesNo("legal_phases", "3", "II.1b");
  yesNo("owners_control_hoa", "5", "II.2");
  // This form saves a "Yes" on line III.1 under the name "Choice1".
  only("(?:choice1|yes)", "converted_building", "yes", "6", "III.1");
  only("no", "converted_building", "no", "6", "III.1", { caution: "The form only asks about the past 3 years." });
  yesNo("gut_rehab", "7", "III.1c");
  only("yes", "conversion_report", "good report", "8", "III.1d");
  if (/^no$/i.test(get("8") || "")) mentions.push("Line III.1d is No: the engineer's report may raise concerns, or there may be no report.");

  num("units_late_60", "How many unit owners are 60 or more days delinquet?", "IV.1", { caution: "The form counts owners. If one owner is late on several units, enter the number of units." });
  only("no", "lender_owes_unpaid_dues", "none", "21", "IV.2");
  if (!/^no$/i.test(get("21") || "") && get("22")) add("lender_owes_unpaid_dues", get("22").toLowerCase(), "22", "IV.2");
  yesNo("hoa_litigation", "23", "IV.3", /^no$/i.test(get("23") || "") ? { caution: "The form doesn't ask about arbitration, mediation or cases that are expected." } : {});

  num("total_units", "Total no. of units", "V.1");
  num("total_units", "How many total units are planned for the project?", "II.1e");
  num("units_sold", "Total no. of units sold and closed", "V.1");
  num("units_owner_occupied", "Total no. of units sold and closed under contract to owner-occupants", "V.1");
  num("units_second_home", "Total no. of units to second home owners", "V.1");
  num("units_investor", "Total no. of units sold and closed or under contract to investor owners", "V.1");
  num("units_hoa_owned", "Total no. of units owned by HOA", "V.1");

  // V.2: owners with more than one unit. Names are never read.
  const rows = [1, 2, 3, 4].map((n) => {
    const end = n === 1 ? "" : ` ${n}`;
    return { developer: get(`4${n}`)?.toLowerCase(), owned: `Number of Units Owned${end}`, market: `Number Leased at Market Rent${end}`, regulated: `Number leased under rent control${end}` };
  }).filter((r) => readNumber(get(r.owned) || "") !== null);
  const total = (list, key) => list.reduce((sum, r) => sum + (readNumber(get(r[key]) || "") ?? NaN), 0);
  const known = (n) => (Number.isFinite(n) ? n : null);
  const developer = rows.filter((r) => r.developer === "yes");
  if (developer.length) {
    add("units_developer_owned", known(total(developer, "owned")), developer[0].owned, "V.2");
    add("developer_market_rentals", known(total(developer, "market")), developer[0].owned, "V.2");
    add("developer_rent_regulated", known(total(developer, "regulated")), developer[0].owned, "V.2");
  }
  // If every unit has been sold and closed, the developer has none left.
  const [all, sold] = ["Total no. of units", "Total no. of units sold and closed"].map((n) => readNumber(get(n) || ""));
  if (!developer.length && all && all === sold && rows.every((r) => r.developer === "no")) add("units_developer_owned", 0, "Total no. of units sold and closed", "V.1");
  const others = rows.filter((r) => r.developer === "no");
  if (others.length && others.length + developer.length === rows.length) {
    const most = others.reduce((a, b) => (total([b], "owned") > total([a], "owned") ? b : a));
    add("largest_other_owner", total([most], "owned"), most.owned, "V.2", { caution: "Leave out the HOA's own units, and units held for affordable or workforce housing." });
  }
  yesNo("owners_own_amenities", "45", "V.3");
  yesNo("commercial_space", "46", "V.4");
  num("commercial_sqft", "Total sq. footage of commerical space", "V.5", { caution: "The form's number may include commercial parking. If so, take the parking out." });
  // The table on line V.4 lists each business. If it adds up to something else, the user picks.
  const spaces = [1, 2, 3, 4].map((n) => `Square Footage${n === 1 ? "" : ` ${n}`}`).filter((n) => get(n));
  const listed = spaces.reduce((sum, n) => sum + (readNumber(get(n)) ?? NaN), 0);
  if (spaces.length && Number.isFinite(listed)) add("commercial_sqft", listed, spaces[0], "V.4 table");

  yesNo("flood_zone", "51", "VI.1", /^yes$/i.test(get("51") || "") ? { caution: "This question is only about zones that start with A or V." } : {});
  if (get("52")) add("flood_policy", "yes", "52", "VI.1");
  if (/other/i.test(get("52") || "")) num("flood_coverage", "Some other amount Enter amount here", "VI.1");
  const both = (a, b) => get(a) && get(b);
  const control = get("554545") ? "554545" : both("121", "5545645") ? "121" : both("55151", "5522312") ? "55151" : null;
  if (control) add("financial_controls", "yes", control, "VI.2");

  const date = readDate(get("Date Completed") || "");
  if (date) {
    add("form_dated", "yes", "Date Completed", "VII");
    add("form_date", date, "Date Completed", "VII");
  }

  const checked = "When was the last building inspection by a licensed architect, licensed engineer, or any other building inspector?";
  const recent = isRecent(get(checked) || "", today);
  if (recent !== null) {
    add("recent_inspection", recent ? "yes" : "no", checked, "Addendum 1");
    if (recent) {
      add("last_inspection", get(checked).trim(), checked, "Addendum 1");
      yesNo("inspection_findings", "61", "Addendum 2");
    }
    only("no", "inspection_critical", "no", "61", "Addendum 2");
    if (/^yes$/i.test(get("61") || "")) only("no", "inspection_critical", "yes", "62", "Addendum 2a");
  }
  if (/^yes$/i.test(get("63") || "")) mentions.push("Addendum line 3 is Yes: the HOA knows of a safety or structural problem. The lender will want to know what it is.");
  yesNo("repair_critical_element", "63", "Addendum 3", /^yes$/i.test(get("63") || "") ? { caution: "The form asks about any safety or structural problem, not only one that could fail within a year." } : {});
  yesNo("code_violations", "71", "Addendum 4");
  yesNo("expected_violations", "72", "Addendum 5");
  yesNo("maintenance_funding_plan", "73", "Addendum 6");
  yesNo("maintenance_schedule", "74", "Addendum 7");
  yesNo("reserve_study", "75", "Addendum 8", /^no$/i.test(get("75") || "") ? { caution: "The form asks about the past 3 years. An older study wouldn't count under the guides." } : {});
  num("reserve_balance", "9", "Addendum 9");

  const [now, planned] = [get("76")?.toLowerCase(), get("81")?.toLowerCase()];
  if (now === "yes" || planned === "yes") {
    add("special_assessments", "yes", now === "yes" ? "76" : "81", now === "yes" ? "Addendum 10" : "Addendum 11");
    let item = 0;
    for (const [on, status, amount, purpose, line] of [[now, "being collected", "10a", "10c", "Addendum 10"], [planned, "planned", "11a", "11c", "Addendum 11"]]) {
      if (on !== "yes") continue;
      const list = { kind: "special assessment", item: item++ };
      hits.push({ id: "sa_status", value: status, quote: `Form 1076, ${line}`, page: fields[line === "Addendum 10" ? "76" : "81"].page, list });
      if (get(purpose)) add("sa_purpose", get(purpose).replace(/\s+/g, " ").slice(0, 80), purpose, line, { list });
      if (get(amount)) num("sa_original_amount", amount, line, { list });
    }
  } else if (now === "no" && planned === "no") add("special_assessments", "no", "76", "Addendum 10 and 11");
  yesNo("hoa_loan", "82", "Addendum 12");
  return { hits, mentions };
}

// ---------- Put it together ----------

// Returns { found, unclear, mentions, blankPages }. "found" has one answer. "unclear" has several, and the user picks.
export function findAnswers(type, { pages, fields }, today) {
  const all = pages.flatMap((p) => p.lines).join("\n");
  const isForm = type === "questionnaire" && /Form 1076/i.test(all);
  let hits = [];
  let mentions = [];
  const flat = isForm && !Object.keys(fields).length ? readFlatForm(pages) : null;
  const boxes = flat ? flat.fields : fields;
  const firstPage = pages.some((p) => officialPage(p) === 1 && !flat?.unread.includes(p.number));
  if (isForm && (Object.keys(boxes).length || flat?.conflicts.length)) {
    ({ hits, mentions } = readForm1076(boxes, today, firstPage));
    // If two boxes on one line look checked, read the form both ways so the user can pick.
    for (const { name, values, page } of flat?.conflicts || []) {
      mentions.push(`Page ${page}: more than one box looks checked on the same line.`);
      for (const value of values) hits.push(...readForm1076({ ...boxes, [name]: { value, page } }, today, firstPage).hits);
    }
    if (flat && !flat.ticks) mentions.push("The check marks on this copy couldn't be read. Only the typed answers were used.");
    if (flat?.unread.length) mentions.push(`Page ${flat.unread.join(", ")} doesn't line up with the official form, so its answers weren't read.`);
  } else {
    const extra = EXTRA[type](pages);
    // The years the budget says it covers, from its title or its dates.
    const years = extra.filter((h) => ["budget_year", "budget_start", "budget_end"].includes(h.id)).map((h) => Number(String(h.value).slice(0, 4)));
    const columns = type === "budget" ? readColumns(pages, new Set(extra.filter((h) => h.id === "budget_year").map((h) => h.value)).size > 1 ? [] : years) : null;
    hits = [...extra, ...search(pages, PATTERNS[type], columns, mentions)];
    if (type === "budget") {
      hits = addMoreDues(hits);
      hits.push(...reserveLine(pages, hits));
    }
    if (isForm) {
      hits.push({ id: "form_type", value: "Form 1076", quote: "Form 1076", page: 1 });
      mentions.push(flat && !flat.unread.length && pages.some(officialPage)
        ? "This Form 1076 looks blank. No answers were found on it."
        : "This copy of Form 1076 doesn't line up with the official one, so its check boxes can't be read.");
    }
    if (hits.some((h) => h.id === "form_date")) hits.push({ ...hits.find((h) => h.id === "form_date"), id: "form_dated", value: "yes" });
  }
  if (isForm) {
    const addendum = pages.find((p) => p.lines.some((l) => /Questionnaire Addendum/i.test(l)));
    hits.push({ id: "form_addendum", value: addendum ? "yes" : "no", quote: addendum ? "Questionnaire Addendum" : "No addendum pages were found", page: addendum?.number || pages.length });
  }

  const groups = new Map();
  for (const h of hits) {
    const key = `${h.list ? `${h.list.kind}/${h.list.item}/` : ""}${h.id}`;
    if (!groups.has(key)) groups.set(key, []);
    const options = groups.get(key);
    if (!options.some((o) => o.value === h.value)) options.push(h);
  }
  const found = [];
  const unclear = [];
  for (const [key, options] of groups) {
    if (options.length === 1) found.push({ key, ...options[0] });
    else unclear.push({ key, id: options[0].id, list: options[0].list, caution: options.find((o) => o.caution)?.caution, options });
  }
  return { found, unclear, mentions, isForm, blankPages: pages.filter((p) => p.blank).map((p) => p.number) };
}

// The questions a document of this kind can be expected to answer. Nothing else counts as missing from it.
export function coverage({ type, isForm }, questions) {
  if (isForm) return [...questions.filter((q) => q.form_1076_line).map((q) => q.id), "form_type", "form_dated", "form_addendum", "special_assessments"];
  return [...new Set([
    ...PATTERNS[type].filter((p) => !p.confirm && p.id !== MORE_DUES).map((p) => p.id),
    ...{ questionnaire: [], budget: ["budget_period", "budget_year", "budget_start", "budget_end", "budget_shows_both"], study: ["reserve_study"], insurance: ["replacement_proof", "master_policy_start", "master_policy_end"], flood: ["flood_policy"] }[type],
  ])];
}

// Works out what kind of document this is from its wording. The user can correct it.
const SIGNS = {
  questionnaire: [/Form 1076/i, /questionnaire/i, /estoppel/i, /resale certificate/i],
  study: [/reserve (?:fund )?(?:study|analysis)/i, /remaining useful life/i, /percent funded|fully funded balance/i],
  flood: [/residential condominium building association|\bRCBAP\b/i, /flood (?:insurance )?(?:policy|declarations)/i, /national flood insurance/i],
  insurance: [/certificate of (?:property|liability)? ?insurance|evidence of (?:commercial )?property/i, /each occurrence|general liability/i, /declarations/i, /policy (?:period|number)/i, /named insured/i],
  budget: [/budget/i, /total (?:operating )?(?:income|revenues?|expenses?)/i, /reserve (?:contribution|transfer|allocation)/i],
};
export function detectType(pages) {
  const all = pages.flatMap((p) => p.lines);
  const top = all.slice(0, 12).join("\n");
  const text = all.join("\n");
  // Wording near the top, where titles are, counts for more. Form 1076 also mentions budgets, reserves and flood insurance.
  const scores = Object.entries(SIGNS).map(([type, signs]) => [type, signs.reduce((n, re) => n + (re.test(top) ? 4 : 0) + (re.test(text) ? 1 : 0), 0)]);
  const [best, second] = scores.sort((a, b) => b[1] - a[1]);
  return best[1] >= 2 && best[1] > second[1] ? best[0] : null;
}
