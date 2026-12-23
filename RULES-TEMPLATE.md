# Rules template

Every guideline the tool checks is one entry in `rules.yaml`. This page shows how to write one.

The project type and review waiver are worked out first, in `project-types.yaml`. Notes inside that file explain it.

> The examples below are **illustrative. Verify against the current guide** before using them.

## Three tips for editing

1. Indent with spaces, never the Tab key. Line things up exactly as shown.
2. Put a space after every colon: `limit: 20`, not `limit:20`.
3. Put wording inside "double quotes".

Lines that start with `#` are notes to yourself. The tool ignores them.

## Blank rule

```yaml
- id: ""
  agency: ""
  topic: ""
  guide_section: ""
  effective_date: ""
  applies_when: {}
  runs_if_waived: "no"
  questions: []
  flag_when: ""
  flag_level: ""
  explanation: ""
  lender_may_request: []
  request_from: []
  owner_checked: "no"
```

## What each line means

| Line | What to put there |
|---|---|
| `id` | A short, unique name that never changes, such as `fannie-single-entity-21-plus` |
| `agency` | `Fannie`, `Freddie` or `Both`. If the limits differ, write one rule for each |
| `topic` | The heading it appears under, such as `Ownership` |
| `guide_section` | Where the rule comes from, such as `B4-2.1-03` |
| `effective_date` | The date of that guide section, as `YYYY-MM-DD`. A future date puts the rule on the Watch list. Leave it blank for common lender practice |
| `goes_by_application_date` | `yes` if the rule depends on the loan application date. A future `effective_date` then doesn't put it on the Watch list |
| `applies_when` | Which projects it covers. `{}` means every project. Otherwise use `project_type` (`new` or `established`), `min_units`, `max_units` or `condition` |
| `runs_if_waived` | `yes` if the check still runs when the project review may be waived. Leave the line out for `no` |
| `check_each` | Runs the rule once for each `special assessment`, `major expense` or `legal case`. If it isn't known whether there are any, the result is "Needs more information" |
| `questions` | The questions it needs. If the answers given already trigger the flag, it shows. If an unanswered one could still trigger it, the result is "Needs more information". Notes and the Watch list never change the result, so an unanswered question there doesn't either |
| `must_answer` | `yes` if every question here needs an answer, even on a note. Any unanswered one gives "Needs more information" |
| `limit` | The number in the guide. Leave this line out if there isn't one |
| `flag_when` | What triggers the flag. Put answers in 'single quotes', such as `'yes'`. Dates look like `'2027-01-04'`. `today`, `year(today)`, `months_ago(36)`, `days_from_now(30)` and `min(a, b)` also work |
| `show_math` | Numbers to show with the result, such as units ÷ total units. Leave the line out if there aren't any |
| `show_answers` | Optional. Questions whose answers show with the result, such as the date of the last inspection. Unanswered ones are left out |
| `flag_level` | See the next table |
| `explanation` | The plain-English message the user sees |
| `partial_when` | Optional. The part of `flag_when` that already looks like a problem when the other document it needs wasn't added. It shows as a potential red flag |
| `partial_explanation` | The message shown for `partial_when`. The two lines go together |
| `lender_may_request` | Documents or answers a lender may want |
| `request_from` | `HOA`, `Management company`, `Insurance provider`, or another party such as `HOA attorney` or `Lender` |
| `owner_checked` | `no` until the project owner has compared the rule with the current guide, then `yes` |

| `flag_level` | Shown to the user as | Changes the result? |
|---|---|---|
| `clear` | Red flag found | Yes |
| `potential` | Potential red flag – review | Yes |
| `needs_info` | Needs more information | Yes |
| `note` | Note | No |
| `watch` | Watch list | No |

## Example 1: a number limit

One owner holding too many units. Fannie Mae and Freddie Mac have different limits, so there are two rules.

```yaml
- id: "fannie-single-entity-21-plus"
  agency: "Fannie"
  topic: "Ownership"
  guide_section: "B4-2.1-03"
  effective_date: "2026-11-04"
  applies_when:
    min_units: 21
  questions: ["total_units", "largest_other_owner"]
  limit: 20
  flag_when: "largest_other_owner / total_units * 100 > limit"
  flag_level: "clear"
  explanation: "One owner appears to hold more than 20% of the units."
  lender_may_request:
    - "List of units held by the owner, and how each one is used"
    - "Leases for rented units"
  request_from: ["HOA", "Management company"]

- id: "freddie-single-entity-21-plus"
  agency: "Freddie"
  topic: "Ownership"
  guide_section: "5701.3(j)"
  effective_date: "2026-05-06"
  applies_when:
    min_units: 21
  questions: ["total_units", "largest_other_owner"]
  limit: 25
  flag_when: "largest_other_owner / total_units * 100 > limit"
  flag_level: "clear"
  explanation: "One owner appears to hold more than 25% of the units."
  lender_may_request:
    - "List of units held by the owner, and how each one is used"
    - "Leases for rented units"
  request_from: ["HOA", "Management company"]
```

**Made-up test:** 40 units, and one owner has 9 that count. 9 ÷ 40 = 22.5%. That is a red flag for Fannie Mae and no red
flag for Freddie Mac.

## Example 2: a yes or no red flag

```yaml
- id: "both-condotel-hotel-services"
  agency: "Both"
  topic: "Condotel"
  guide_section: "Fannie B4-2.1-03; Freddie 5701.3(b)"
  effective_date: "2026-11-04"
  applies_when: {}
  questions: ["hotel_type_services"]
  flag_when: "hotel_type_services == 'yes'"
  flag_level: "clear"
  explanation: "The project appears to offer hotel-type services. The lender must confirm it is not a condotel."
  lender_may_request:
    - "Rules and regulations"
    - "Filed condominium declaration"
    - "Bylaws"
    - "Agreements between the HOA and third parties"
  request_from: ["HOA", "Management company"]
```

## Example 3: a judgment call

Nobody can settle this one with a number, so it is always a potential red flag.

```yaml
- id: "both-litigation-may-be-minor"
  agency: "Both"
  topic: "Litigation"
  guide_section: "Fannie B4-2.1-03; Freddie 5701.3(i)"
  effective_date: "2026-11-04"
  applies_when: {}
  questions: ["pending_litigation", "litigation_affects_safety_or_use"]
  flag_when: "pending_litigation == 'yes' and litigation_affects_safety_or_use == 'no'"
  flag_level: "potential"
  explanation: "There is pending litigation. The lender decides whether it is minor."
  lender_may_request:
    - "Filed court complaint"
    - "Recent attorney opinion letter"
  request_from: ["HOA", "Management company", "HOA attorney"]
```

## How a question is written

Questions live in `questions.yaml`. Each is written once, and many rules can use it.

```yaml
- id: "hotel_type_services"
  section: "Condotel"
  text: "Does the project offer hotel-type services, such as a registration desk, daily cleaning or short-term rentals?"
  help: "Check the HOA website, the rules and any management agreements."
  answer_type: "yes_no"        # yes_no, number, money, date, choice or text
  form_1076_line: "I.8a"       # leave blank if the form doesn't ask it
```

Every question automatically gets a "Don't know" choice.

Add `label: "Total units"`, a short name, to any question that `show_math` or `show_answers` uses. The results show it next to the number or answer.

Add `ask_when` to ask a question only in some cases, such as `ask_when: "unit_styles == 'mix'"`. A question that isn't
asked doesn't count as unanswered, and a number that isn't asked for counts as 0.

Add `ask_for_each: "special assessment"` to ask a question once for every special assessment.

## Calculated numbers

`calculations.yaml` holds numbers the tool works out from the answers, such as the developer units that count toward the
single-owner limit. Rules use them by name, just like answers.

## Before adding a rule

- [ ] The limit and wording match the current guide
- [ ] The guide section and date are filled in
- [ ] It says "may" or "appears to", and never "eligible", "ineligible", "warrantable" or "approved"
- [ ] It says what a lender may ask for, and who to ask
- [ ] A made-up example in `samples/test-projects.yaml` gives the result you expect
- [ ] `tests.html` shows that everything passed
- [ ] It contains no real project, loan or borrower details
