// Looks for answers in a document with fixed search patterns. No AI: it only recognizes the wording listed here.
// Anything it isn't sure about is left for the user.
import { shiftMonths } from "./expression.js";

export const DOCUMENTS = [
  { type: "questionnaire", name: "Condo questionnaire", help: "Form 1076 works best, especially if it was filled in on a computer." },
  { type: "budget", name: "HOA budget", help: "The current year's budget, showing income and expenses." },
  { type: "study", name: "Reserve study", help: "The full study or its latest update." },
  { type: "insurance", name: "Master insurance", help: "The certificate or declarations pages for property, liability and fidelity." },
  { type: "flood", name: "Flood policy", help: "Only if the building is in a flood zone." },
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
    { id: "budget_reserves", kind: "money", yearly: true, before: /(?:reserve (?:contributions?|funding|transfers?|allocation|deposits?)|(?:transfers?|contributions?) to (?:the )?reserves?(?: fund)?|^(?:\d+\s+)?replacement reserves?)/i },
    { id: "budget_total_income", kind: "money", yearly: true, before: /total (?:operating )?(?:income|revenues?)/i },
    { id: "budget_adopted", says: "proposed or draft", when: /\b(?:proposed|draft)\b(?=.*budget)|budget.*\b(?:proposed|draft)\b/i },
    { id: "budget_adopted", says: "adopted", when: /\b(?:adopted|approved)\b(?=.*(?:budget|board))|(?:budget|board).*\b(?:adopted|approved)\b/i },
    { id: "budget_special_assessment", says: "yes", when: /special assessments?\b/i, caution: "The words “special assessment” appear. Make sure the budget really has one." },
  ],
  study: [
    { id: "study_date", kind: "date", before: /(?:report|study|update|revision) date|date of (?:report|study|update)|date prepared|prepared on/i },
    { id: "study_recommended", kind: "money", yearly: true, before: /recommended (?:annual |yearly |reserve )*(?:contribution|funding|allocation)/i, caution: "Make sure this is for the same year as the budget." },
    { id: "study_baseline", says: "yes", when: /baseline funding/i, caution: "The words “baseline funding” appear. Make sure it is the method this study uses, not only a definition." },
  ],
  insurance: [
    { id: "replacement_proof", says: "GRC or ERC", when: /(?:guaranteed|extended) replacement cost/i, caution: "Make sure it is included, not only mentioned." },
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

function search(pages, patterns) {
  const hits = [];
  for (const { number: page, lines } of pages) {
    for (const line of lines) {
      for (const p of patterns) {
        if (p.says) {
          const m = line.match(p.when);
          if (m && !DENIED.test(line)) hits.push({ id: p.id, value: p.says, quote: quoteOf(m[0].length > 6 ? m[0] : line), page, caution: p.caution });
          continue;
        }
        const m = line.match(p.before);
        if (!m) continue;
        // The questions ask for yearly amounts, so a monthly one would be wrong.
        if (p.yearly && MONTHLY.test(line)) continue;
        const rest = line.slice(m.index + m[0].length);
        const values = p.kind === "date"
          ? (rest.match(new RegExp(DATE, "gi")) || []).map(readDate).filter(Boolean)
          : numbers(rest, p.kind === "money").filter((n) => p.kind === "money" || Number.isInteger(n));
        // Quote only the matched wording and what follows it, so nearby names aren't copied.
        for (const value of values) hits.push({ id: p.id, value, quote: quoteOf(line.slice(m.index)), page, caution: p.caution });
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

// ---------- Form 1076, filled in on a computer ----------

export function readForm1076(fields, today) {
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

  if (get("8a")) mentions.push("Line I.8a is checked: hotel-type activity, rental pooling or limits on living in the unit. Look closely at the Condotel questions.");
  only("yes", "resale_restrictions", "yes", "8b", "I.8b");
  only("yes", "manufactured_homes", "yes", "8c", "I.8c");
  only("yes", "mandatory_membership", "yes", "8d", "I.8d", { caution: "This question is only about amenities an outside party owns." });
  only("yes", "hoa_other_income", "yes", "8e", "I.8e");
  only("yes", "continuing_care", "yes", "8f", "I.8f");

  yesNo("project_complete", "Group1", "II.1");
  yesNo("more_phases", "2", "II.1a");
  yesNo("legal_phases", "3", "II.1b");
  yesNo("owners_control_hoa", "5", "II.2");
  // This form saves a "Yes" on line III.1 under the name "Choice1".
  only("(?:choice1|yes)", "converted_building", "yes", "6", "III.1");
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
  const others = rows.filter((r) => r.developer === "no");
  if (others.length && others.length + developer.length === rows.length) {
    const most = others.reduce((a, b) => (total([b], "owned") > total([a], "owned") ? b : a));
    add("largest_other_owner", total([most], "owned"), most.owned, "V.2", { caution: "Leave out the HOA's own units, and units held for affordable or workforce housing." });
  }
  yesNo("owners_own_amenities", "45", "V.3");
  yesNo("commercial_space", "46", "V.4");
  num("commercial_sqft", "Total sq. footage of commerical space", "V.5", { caution: "The form's number may include commercial parking. If so, take the parking out." });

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
  const inspected = readDate(get(checked) || "");
  if (inspected) {
    add("recent_inspection", inspected >= shiftMonths(today, -36) && inspected <= today ? "yes" : "no", checked, "Addendum 1");
    only("no", "inspection_critical", "no", "61", "Addendum 2");
    if (/^yes$/i.test(get("61") || "")) only("no", "inspection_critical", "yes", "62", "Addendum 2a");
  }
  if (/^yes$/i.test(get("63") || "")) mentions.push("Addendum line 3 is Yes: the HOA knows of a safety or structural problem. Look closely at the Critical repairs questions.");
  only("no", "repair_critical_element", "no", "63", "Addendum 3");
  yesNo("code_violations", "71", "Addendum 4");
  yesNo("expected_violations", "72", "Addendum 5");
  yesNo("maintenance_funding_plan", "73", "Addendum 6");
  yesNo("maintenance_schedule", "74", "Addendum 7");
  only("yes", "reserve_study", "yes", "75", "Addendum 8");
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
  if (isForm && Object.keys(fields).length) {
    ({ hits, mentions } = readForm1076(fields, today));
  } else {
    hits = [...EXTRA[type](pages), ...search(pages, PATTERNS[type])];
    if (isForm) {
      hits.push({ id: "form_type", value: "Form 1076", quote: "Form 1076", page: 1 });
      mentions.push("This Form 1076 wasn't filled in on a computer, or was saved as a flat copy. Its check boxes can't be read, so please answer those questions yourself.");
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

// The questions each kind of document can usually answer, used to say what wasn't found.
export const canAnswer = (type) => [...new Set([
  ...PATTERNS[type].map((p) => p.id),
  ...{ questionnaire: [], budget: ["budget_period"], study: ["reserve_study"], insurance: ["master_policy_start", "master_policy_end"], flood: ["flood_policy"] }[type],
])];
