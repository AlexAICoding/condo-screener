# Condo Screener: project plan

Last updated December 21, 2026. Status: **planning**. No app code has been written.

## Purpose

Condo Screener is a free website for loan officers and realtors. It compares facts about a condo project with
the Fannie Mae and Freddie Mac condo project guidelines and shows:

- red flags and potential red flags
- what a lender may ask for or put a condition on
- who to ask: the HOA, its management company, or its insurance provider

It gives **no eligibility decisions**, and never says a project is warrantable or non-warrantable.

## Ground rules

- **Fixed rules only.** No AI and no paid services in the finished app.
- **Two separate results,** one for Fannie Mae and one for Freddie Mac.
- **Only the documents added are reviewed.** The tool never asks for a document the user didn't add.
- **Nothing is skipped silently.** If an added document should have an answer but doesn't, it shows as "Needs more information". A rule that needs a different document is listed as "Not checked".
- **A likely problem is never hidden.** If what is known already looks like a problem, it shows as a potential red flag, even when another document might explain it (`partial_when` in `rules.yaml`).
- **"Check with your lender."** Used wherever lenders handle something differently.
- **Private by design.** Documents are read inside the user's browser. Nothing is saved or sent anywhere.
- **No real data in this repo.** No real loan, borrower or project information, ever. Examples and tests are made up.
- **No guide PDFs in this repo.** They are copyrighted. They stay in the `private/` folder, which Git ignores.

## Scope of version 1

- **Project types:** established condos, new construction, and new conversions (existing buildings converted to condos).
- **Review type:** full review only.
- **Saving results:** print or save as PDF.

### Waived projects

Review may be waived for projects of 10 or fewer units, or when the unit being financed is detached. In a project with
both attached and detached units, only the detached units qualify. Attached units in a 5–10 unit project that is part of a
master association do **not** qualify. For Fannie Mae, neither do those in a larger development. Waived projects still get these basic checks, and a
failed check still shows as a red flag:

- not a condotel, houseboat or timeshare
- not terminating or insolvent
- insurance (general liability and fidelity are not required)
- priority lien (Fannie Mae)
- no manufactured homes. For both agencies, the waiver does not apply if the project contains any

### Asked early, for every project

"Is it known that Fannie Mae or Freddie Mac has determined this project ineligible?" Answered per agency. Yes is a red
flag for that agency. Don't know gives "Needs more information".

## Results

| Label | Meaning |
|---|---|
| **Red flag found** | A guideline limit or requirement does not appear to be met |
| **Potential red flag – review** | A lender is likely to question this |
| **Needs more information** | A question is unanswered or a document is unclear |
| **No red flags found in your answers** | Nothing was flagged. This is not an approval |
| **Project review may be waived** | The waiver appears to apply. Basic checks still run |

Two extras never change the result:
- **Notes:** useful information, such as a reserve study that is over 3 years old.
- **Watch list:** things that could become a problem, and announced rules that have not taken effect yet.

**Order of checks, per agency:**
1. Work out the project type, then the waiver.
2. Run every rule that applies to that agency and project type.
3. Show the most serious label: Red flag found, then Potential red flag, then Needs more information, then No red flags found.

Every flag shows the reason, the guide section, what the lender may ask for, and who to ask. Every calculation is shown.

## Disclosure

Shown on the Home screen, and at the top and bottom of every result, printed copies included.

> **Screening feedback only. This tool does not provide any eligibility decisions.** It does not
> determine whether a condominium project is warrantable or non-warrantable, and its results are
> not a decision by Fannie Mae, Freddie Mac or any lender. It points out red flags, potential red flags, and items a lender may ask the HOA,
> management company or insurance provider about. Lenders often have their own guidelines
> (overlays) that are stricter than the agencies' — an item shown here with no red flag may
> still be a concern for a particular lender. Always confirm with your lender. Results are based
> on your answers and on the guide versions listed: Fannie Mae Selling Guide [date], Freddie Mac
> Guide [date]. This tool does not provide a structural assessment or decide whether a repair is
> critical. Any engineer's reports, inspections or structural reserve studies should be provided
> to the lender for evaluation.

"Warrantable", "non-warrantable", "eligible", "ineligible" and "approved" are never used as a result.

## Screens

1. **Documents (first page):** what the tool does, one place to add PDFs, and "Please check" when an answer isn't clear.
2. **Results:** the documents reviewed, Fannie Mae and Freddie Mac side by side, "Information used" with editing, topics not checked, and Print.
3. **About:** how it works, guide versions, and an acronym list.

The first version also had a long list of questions to fill in. It was removed on December 22, 2026, so the tool reviews only what the user adds. The topics below were first written as questions. They now describe the answers the tool looks for.

## What the tool checks

### Base questionnaire: Form 1076

Source: Fannie Mae Form 1076 / Freddie Mac Form 476, March 2016 with the December 2021 addendum (8 pages). It is one joint form for both agencies. Confirmed as the current version on December 21, 2026.

**How it is used:**
- `questions.yaml` follows the form's sections and wording, and each question stores its form line, e.g. "V.1" or "Addendum 10a".
- **A completed Form 1076:** the PDF has fillable fields, so when it is filled in digitally the app reads each field and checkbox directly. A printed (flattened) copy is read by where each answer sits on the page, using `js/form-1076-map.js`. Two checked boxes on one line go to "Please check". Scans can't be read.
- **Any other questionnaire:** the app looks for the same topics by keyword and lines them up against Form 1076. Only the answers such a form usually has can be listed as not found.
- **Addendum missing** (pages 6–8, building safety): Potential red flag, "The lender will likely ask for the addendum."
- **Not pulled into the results:** tax IDs and the names, phone numbers and emails of preparers, attorneys and lenders. Unit owners' names are not pulled either; entities appear as "Owner 1", "Owner 2".

**Other topics the form adds:**

| Form line | Topic | Handling |
|---|---|---|
| IV.2 | Lender's liability for unpaid dues after foreclosure | Priority lien check. "1 to 6 months" is within Fannie's limit (B4-2.1-01). "7 to 12" or "More than 12 months" is flagged, subject to the guides' exceptions |
| I.8b | Deed or resale restrictions | Potential red flag. The lender may ask for the restriction documents |
| Addendum 4–5 | Current or expected building or zoning violations | Joins the Critical repairs section. The lender may ask for the violation notice and repair plan |
| Addendum 6–7 | Funding plan and schedule for deferred maintenance | "No" is a Potential red flag |
| Addendum 9 | Current reserve balance | Shown, and used for the litigation 10% test and the fidelity maximum-funds figure |
| Addendum 12 | HOA loans for improvements | Note. The lender may ask for the amount, terms and purpose |

**Things the form does not ask, so they are only checked if another document shows them:**
- 30-day delinquencies, and 60+ day lates on special assessments
- unsold developer units for sale, and non-evict units
- special assessment start and end dates, and any balance due at closing
- total project square footage
- evacuation orders, termination or insolvency
- budget figures and insurance coverage amounts

**Unit counts:** the form has no line for unsold units, so a new project's rows can be lower than the total without being wrong. The tool asks for the unsold count and includes it before showing a mismatch.

### Uploading documents

The user can upload the condo questionnaire, budget, reserve study, and insurance certificates or declarations pages.

1. **Reading:** the app pulls the text out of digital PDFs inside the browser, using PDF.js. That is a free, open-source PDF reader bundled with the site. There is no AI, no paid service, and nothing is sent anywhere.
2. **Finding answers:** fixed search patterns look for known items, for example:
   - "Fidelity" or "Employee Dishonesty" followed by a dollar amount
   - the policy period dates
   - "per unit deductible"
   - ERC / GRC
   - the budget year
   - total assessment income
   - the reserve contribution
   - the questionnaire's completion date
3. **Clear answers are used right away.** Each shows **where it came from**, e.g. "page 2: 'Employee Dishonesty $50,000'", and can be edited on the results page.
4. **Unclear answers wait for the user.** More than one match, or wording that may mean something else, goes to "Please check" and isn't used until the user picks. An answer that isn't found can be typed in, but doesn't have to be.
5. **Checks:** the answers run through `rules.yaml`. That file holds the Fannie and Freddie guidelines turned into checks, each with its guide section number, so every flag can cite its source.
6. **Privacy:** uploads stay in the browser tab and are gone when it closes. Nothing is stored or uploaded to any server. Because the site is public, the test files and sample PDFs in the repo are made up.

Limits to state plainly on screen:
- Scanned or photographed pages can't be read.
- Handwriting legibility can't be judged by the app, so that question is always asked of the user.

### Questionnaire form check

These questions are about the questionnaire or other form the answers came from. Where the app can find an answer in the uploaded file, it pre-fills it. The form type and completion date are examples. Each answer can raise a potential red flag:

| Question | If... | Note shown |
|---|---|---|
| What type of document is it? Choices: lender condo questionnaire (e.g. Fannie Form 1076, or a lender's own form), limited or streamlined questionnaire, estoppel letter, resale certificate, other | Estoppel letter or resale certificate | "Generally **not acceptable** to lenders in place of a condo questionnaire. These forms don't answer lender-specific questions. The information can still be reviewed, but expect the lender to ask for a completed lender questionnaire." |
| | Limited or streamlined questionnaire | "The lender will likely ask for a full review questionnaire." |
| What date was it completed? | More than 6 months before today | "Some lenders won't accept a questionnaire completed more than 6 months ago. Expect an updated form." |
| | Date missing | "Form is not dated. The lender may ask for a dated, completed form." |
| Is any handwriting hard to read, sloppy, or crossed out or corrected? | Yes | "Illegible or altered handwriting. The lender may question these answers or ask for a clean copy." |
| Are any questions left blank? | Yes | "Incomplete form. The lender may ask the HOA or management company to complete it." |

No signature question: these forms aren't normally signed. The lender may request an updated, dated lender questionnaire, from the HOA or management company.
The 6-month figure lives in `rules.yaml`, so it can be edited.

### Project type

A short section near the start of the questionnaire works out the project type **separately for each agency**, because the definitions differ. The answer decides which rules apply. The results page shows the type it determined, and the reason for it.

**Questions:**
1. How many total units are in the project, and are any detached?
   (This sets up the waiver check.)
2. How many units have been sold and conveyed to buyers, not counting the developer? Enter a number, or "Don't know".
3. Is the whole project complete, including all units, common elements and amenities, and any master-association facilities?
4. Can more phases or land still be added (phasing or annexation)?
5. Have the unit owners taken control of the HOA from the developer?
6. Are any unsold units held back by the developer as rentals? If so, how many? Are HOA dues paid current on them? Are there any active or pending special assessments?
   (Fannie's 80% exception.)
7. Was the project created by converting an existing building, such as apartments, a hotel or an office?
   - If yes, when was the condo legally created?
   - Was it a gut rehab? That means taken down to the shell, with all HVAC and electrical replaced or brought up to code (Fannie B4-2.2-01, Freddie 5701).
   - Or a non-gut rehab? That means cosmetic work such as appliances and carpet (Fannie B4-2.2-04).
   - Was it a hotel or similar transient housing before?

**How the type is decided:**

| Type | Fannie (B4-2.1-01) | Freddie (5701.1 glossary) |
|---|---|---|
| Established | ≥90% conveyed (or ≥80% with the developer rental-holdback exception), 100% complete, no phasing, owners control the HOA | ≥75% conveyed, complete including master facilities, no phasing, owners control the HOA |
| New | Fails any established test | Fails any established test |
| Gut conversion | Judged by the established tests only. The 3-year architect's or engineer's report applies here too | Same tests. No engineer report needed |
| Non-gut conversion | Judged by the established tests. **If not established, attached, and 5 or more residential units:** potential red flag, "May need a PERS review by Fannie Mae — check with your lender". The guide says ">4 units" in B4-2.2-01 but ">10 units" in B4-2.2-04, so the tool uses the stricter one. For a conversion legally created within 3 years, an architect's or engineer's report is also needed (B4-2.2-01) | Judged by the established tests. If legally created within 3 years, an engineer's report is needed: structurally sound, and major systems' remaining life. The lender may ask the HOA for it |
| Hotel conversion | Red flag unless it was a gut rehab and no hotel traits remain | Same (5701.3(b)) |

Fannie Mae's guide also calls any "newly converted" project new, without saying how recent that is. The tool still uses the established tests, and shows a Note on conversions from the last 3 years.

Freddie Mac also needs a recently converted new project to have a working capital fund.

So one project can be **Established for Freddie and New for Fannie**: for example, 80% sold with no rental holdback. The results show both.

Any "Don't know" answer gives **Needs more information** for the type. The tool then shows both the new-project and established-project rules, labelled "may apply".

### Unit count check

**Inputs** (from the questionnaire, or asked):
- total units
- units that are owner-occupied
- second homes
- investor or rental units
- HOA-owned units
- units the developer still owns, for sale or rented. Units under contract to a buyer are counted with the buyers

**Tally check:**
- The tool adds up the breakdown and compares it with the total units on the questionnaire.
- If they don't match, the tool shows a **Note**, highlighted: "The occupancy breakdown adds up to 48 units, but the questionnaire shows 50 total units. The count is off by 2. The lender may question the accuracy of the questionnaire and ask for a corrected one (from the HOA / management company)."
- The calculation is shown in full: "38 owner + 4 second home + 5 investor + 0 HOA + 1 developer = 48 vs. 50 total."

**Correcting the count (optional):**
- Every count, the total included, appears in the **Information used** panel and can be edited.
- Once corrected, a **Re-evaluate** clears the mismatch note. The edited figures stay marked "Edited by you", with the questionnaire's original numbers, so the printed results show that a correction was made.
- If the user doesn't correct it, the rules run on the questionnaire's numbers as they are.

**These counts also feed other rules:**
- investor plus second-home share (the condotel indicator at 75%+)
- single-entity ownership (developer and HOA units, each checked on its own: Fannie 20%, Freddie 25% for 21+ units)
- the "Established" sold test

### Single-entity ownership

When the developer, sponsor or a related entity holds units, the tool asks how many fall into each category:

| Category | Counted in single-entity %? |
|---|---|
| **Vacant and for sale** (actively marketed) | No |
| Held as **market-rate rentals** | **Yes** |
| **Rent-controlled or rent-stabilized**, without non-eviction protection | **Yes** |
| **Non-evict**: under non-eviction rent regulation, so the tenant can't be removed | No |
| **Not accounted for**, such as vacant but not for sale | **Yes**, until the HOA explains them |

**Calculation shown:** "Developer units that count: 4 market-rate + 2 rent-stabilized = 6 ÷ 40 total units = 15%. Limit: Fannie 20%, Freddie 25% (21+ units)." Smaller projects use the unit-count limits: 2 units for 5–10 units in a master association, or for 11–20 units.

| Situation | Result |
|---|---|
| Units that count are over the limit | Red flag. The lender may ask for the developer's unit list and the leases (from the HOA / management company) |
| The developer holds units but the split isn't known | Needs more information. "Ask the HOA or management company how many developer-held units are for sale, market-rate rentals, rent-controlled or stabilized, or non-evict." |
| Rent-controlled or stabilized units exist, but it isn't known whether they have non-eviction protection | Needs more information. The percentage is shown both ways |
| Non-evict units exist | Note: "Not counted toward the single-entity limit. The lender may still ask for a list of these units and their status." |
| The breakdown doesn't add up to the developer's total units | Note, the same as the occupancy tally check. Editable in the Information used panel |

Any other single owner (investor, partnership, company) counts with all of its units, except units held for affordable
housing or a college's workforce housing.

**Purchase exception:** both guides may allow a purchase over the limit if it reduces that owner's share, the owner holds
49% or less and is marketing units, dues are current, and there are no special assessments. The flag still shows, and its
message mentions this.

**What the guides say** (Fannie B4-2.1-03, Freddie 5701.3(j)): vacant units being marketed for sale, and affordable-housing units, including those under non-eviction rent regulation, may be left out. Leased units otherwise count.

The Fannie 80% established exception (developer rentals ≤20%, dues current, no special assessments) uses the same developer-rental answers.

### HOA dues delinquencies

**Inputs** (from the questionnaire, or asked):
- total units
- units **60+ days** late on HOA dues
- units **30–59 days** late, if the form shows them. Most lender questionnaires ask only for 60+ days.

**Checks:**

| Situation | Result | Note |
|---|---|---|
| 60+ day lates are more than 15% of total units | Red flag (Fannie B4-2.2-01, Freddie 5701.5) | "X of Y units (Z%) are 60+ days delinquent. The limit is 15%." The lender may ask for the current delinquency report (from the management company) |
| 60+ day lates are not known | Needs more information | |
| The form also shows 30-day lates | **Watch list** (does not change the result) | "This form also shows N units 30 days late. If they stay unpaid, they become 60-day lates. 60+ day + 30-day combined = M units (P%)." |
| The combined figure is over 15% | Watch list, highlighted | "If the 30-day lates aren't paid, 60+ day delinquencies would exceed the 15% limit and could become a red flag. The lender may ask for an updated delinquency report closer to closing." |

The tool always shows the calculation: units ÷ total units = %.

### Budget

**Questions:**
1. What period does the budget cover?
   - Calendar year: enter the year, e.g. "2026".
   - Fiscal year: enter the start and end dates.
   - Not stated or don't know.
2. Does the budget show both income **and** expenses?
3. Has the board approved or adopted this budget, or is it marked "proposed" or "draft"?

**How the tool judges it.** "Today" means the date the screening is run, shown on the results.

| Situation | Result | Note shown |
|---|---|---|
| Only a year is shown, e.g. "2026" | Treated as a calendar year through **December 31** of that year | "Budget assumed to be a calendar-year budget ending 12/31/2026." |
| The budget's end date is before today | Potential red flag | "Budget has expired. The lender may ask for the current budget." Request from: HOA / management company |
| The period is not stated | Needs more information | "Budget period not shown. The lender may ask for a budget showing its budget year." |
| Income or expenses are missing | Potential red flag | "Budget must show both income and expenses. The lender may ask for a complete budget." |
| Proposed or draft, not yet approved | Potential red flag | "Budget is not board-approved. The lender may ask for the adopted budget." Request from: HOA / management company |

The reserve, HOA income and Freddie deductible-funding checks all use this budget. When it has expired, they still run, and the expired-budget flag says so. A budget that hasn't started yet gets a Note: the lender may also ask for the one in effect now.

### Reserve study

**Questions:**
1. Is there a reserve study? What is its date?
2. For the budget year, what reserve contribution does the study **recommend**? (Find the same year as the budget.)
3. What is the budget's actual reserve contribution? This reuses the budget answers.
4. What major expenses are coming up? For each one, enter the item, the year, the estimated cost, and whether it is already funded. For example: roof replacement, 2027, $450,000, partly funded.

**How the tool judges it:**

| Situation | Result | Note |
|---|---|---|
| Study is more than 3 years old | **Note, not a red flag** | "Reserve study is over 3 years old. Some lenders may consider it too old and ask for an updated study (from the HOA / management company)." |
| Study date not known | Needs more information | |
| Budget contribution compared with the study's recommendation for the same year | Always shown side by side | "Budget: $X. Study recommends: $Y. Difference: $Z (N%)." |
| The budget contributes **less** than the study recommends | Potential red flag | "Budget contributes less to reserves than the reserve study recommends. The lender may question whether reserves are adequate." The lender may ask for the board's explanation or funding plan (from the HOA / management company) |
| The study doesn't cover the budget year | Note | "Study doesn't show a recommendation for the budget year. Comparison not possible." |
| Major expenses entered | Always listed, soonest first, with the **cost per unit** (cost ÷ total units) | "Upcoming major expenses the HOA will face." |
| An expense is within 12 months, not fully funded, and over $10,000 per unit | Red flag. This is the **critical repairs** rule (Fannie B4-2.1-03, Freddie 5701.3(n)) | The lender may ask for the funding plan, special assessment details, or contracts (from the HOA / management company) |

How this ties to the reserve rules: both agencies require **10% reserves** in the budget. The percentage is the **budgeted reserve allocation ÷ annual budgeted assessment income**. Both guides allow some income to be left out, such as special assessments and utilities collected from owners. Both (Fannie B4-2.2-01, Freddie 5701.5) also accept a reserve study from the last 3 years (36 months) in place of the percentage, but only if the budget includes the study's highest recommended contribution and the study doesn't use baseline funding, which lets the balance fall close to zero.

| Reserves are under the minimum, and... | Result |
|---|---|
| There is no study, or it is too old, uses baseline funding, or recommends more than the budget | Red flag |
| The study appears to meet those tests | Potential red flag. The lender must review the study |
| New project, Freddie Mac only: buyers must pay at least 2 months of dues into a working capital fund at closing | Potential red flag. The lender must review the project documents |

The age of the study alone is never the red flag.

Freddie's minimum rises to 15% for applications received on or after January 4, 2027. The tool asks for the application date when reserves are under 15%, and uses the minimum for that date. Earlier applications with 10% to 15% reserves get a Watch list item about the change.

### Critical repairs and special assessments

Sources:
- Fannie B4-2.1-03, "Projects in Need of Critical Repairs" (11/04/2026)
- Freddie 5701.3(n) and the Glossary "Critical Repairs" (as of 11/02/26)

The two definitions are nearly word for word the same.

**Questions.** Each can be pre-filled from an uploaded questionnaire, minutes, reserve study or inspection report.
1. Does the HOA know of any repairs or deficiencies that could lead to failure of a critical element or system within one year?
2. Any mold, water intrusion or damaging leaks in the buildings, that have not been repaired?
3. Any advanced physical deterioration?
4. Has the project failed any state, county or local mandatory inspection or certification for structural safety, soundness or habitability? Examples are Florida milestone and SIRS inspections, and facade inspections.
5. Are there repairs costing more than $10,000 per unit that should be done within 12 months and are **not funded**? Repairs paid by a special assessment, or by unit owners, don't count here.
6. Is any building under a full or partial **evacuation order**?
7. Has a structural or mechanical inspection been completed in the last 3 years? If yes:
   - Does it say critical repairs are needed?
   - Does it require any regulatory action?
8. Are any repairs isolated to one or a few units, without affecting the whole project? (This is the guides' exception.)

The prompt shows the guides' examples: sea walls, elevators, waterproofing, stairwells, balconies, foundation, electrical systems, parking structures, and other load-bearing structures.

**Special assessments.** For each current or planned assessment the tool asks for:
- purpose
- approval date
- status: planned, meaning approved by owners but not yet started by the board, or being collected
- original amount
- amount remaining
- payoff date

Both guides require exactly these details.

**When a special assessment appears on the budget and/or the questionnaire**:
- A Note always appears: "Special assessments are disclosed. Lenders will ask for more details about each one."
- The "Lender may request" list (from the HOA / management company) adds these details for each assessment:
  - the **reason** or purpose
  - **start and end dates**
  - payment amount: **monthly or one-time**, and how much
  - the number of units **60+ days late on special assessment payments**. Both agencies apply the 15% delinquency limit to each special assessment separately (Fannie B4-2.2-01, Freddie 5701.5). Over 15% is a red flag, and the math is shown as in the dues delinquency check
  - whether a **special assessment balance is due at closing** for the subject unit, and how much. If yes: a Note, "The lender will want to know who is paying the balance at closing"
- If the budget shows a special assessment and the questionnaire doesn't, or the other way round, a mismatch Note appears: "The lender may ask the HOA to confirm."
- Each detail the user doesn't have shows as **Needs more information**.

| Situation | Result | Lender may request (from) |
|---|---|---|
| Any of questions 1–6 is Yes, and not isolated to a few units | **Red flag**: "Project may be in need of critical repairs. The lender will determine" | Engineer's report confirming repairs, contracts, funding plan (HOA / management company) |
| Evacuation order | **Red flag** until the building is remediated and deemed safe | Proof the order was lifted (HOA) |
| An inspection within 3 years shows critical repairs or regulatory action | **Red flag** | The inspection report, plus an engineer's report showing the repairs resolved the issue (HOA) |
| An inspection exists, but the user doesn't know what it says | Needs more information | The inspection report (HOA / management company) |
| A special assessment exists | Each one is listed with its details. If its purpose is a critical repair that has not been remediated: **Red flag**. Fannie B4-2.1-03 says the project is ineligible until it is remediated. If the user isn't sure whether the purpose is critical: Potential red flag – review | Special assessment details, minutes, repair contracts (HOA / management company) |
| Special assessment details are missing | Needs more information | Special assessment letter or schedule (HOA / management company) |
| Repairs isolated to a few units | Note: "Isolated unit repairs. The critical repair rule may not apply" | |
| Routine repairs: preventive, or normal capital replacement within the budget | Note only. No flag | |

**Structural documents notice**:
- It is shown in the Critical repairs section of every result.
- It is shown regardless of the answers, and is also repeated in the disclosure.
- The wording is stored in `guides.yaml`, so it can be edited.

> **Structural documents should go to the lender.** If any engineer's reports, structural or
> mechanical inspections, structural integrity reserve studies (SIRS), milestone inspections, or
> other documents that provide a structural assessment are available, provide them to the lender
> for evaluation. **This tool does not provide a structural assessment and does not determine
> whether a needed repair is a critical repair, routine maintenance, or a capital improvement.**
> It only points out items a lender is likely to review or ask about.

If the user indicates such a document exists, it is also added to the "Lender may request" list (from the HOA / management company).

Because of this, the flags in this section are worded as "**may** be in need of critical repairs" and "the lender will determine", never as a finding.

This section links to two other sections:
- the reserve study's **major upcoming expenses**, which feed question 5
- the **minutes**: "Lender may ask for the last 12 months of board minutes" is shown when anything in this section is flagged

### Litigation

Sources: Fannie B4-2.1-03, Freddie 5701.3(i).

**Questions:**
1. Is the HOA a party to any pending lawsuit, arbitration or mediation, or is one expected?
2. Is the developer or sponsor a party to one that relates to the project's safety, structural soundness, habitability or functional use?
3. For each case: what is it about, is the HOA suing or being sued, what is the amount, and has the insurance company agreed to defend and cover it?

**For any and all cases, however minor, the tool always lists**:
- the **filed court complaint**, or the most recent amended complaint
- a **recent attorney opinion letter**. Freddie's letter must state the reason for the case, that the insurer has committed to the defense, and that any judgment or settlement would be covered

Request from: HOA / management company / HOA's attorney.

| Situation | Result |
|---|---|
| Relates to safety, structure, habitability or functional use | Red flag |
| May fit a guide's "minor matter" exception, e.g. insurer defending and covering it, HOA collecting past-due dues, amount no more than 10% of funded reserves | Potential red flag – review: "The lender decides whether this is minor" |
| HOA suing over another matter, or damage to one unit only, over 10% of reserves and not insured (added 12/22) | Fannie: Potential red flag – review. Freddie: Red flag, because its guide doesn't list these as minor |
| Injury or death, or a construction-defect case brought by the HOA | Red flag, with a note that Fannie allows narrow exceptions |
| Not known | Needs more information |

### Condotel and short-term rentals

- Uses the full condotel lists in Fannie B4-2.1-03 and Freddie 5701.3(b).
- The tool **always** says: "The lender must confirm that the project is not a condotel." It always lists these documents (from the HOA / management company):
  - rules and regulations
  - filed (recorded) condominium declaration
  - bylaws
  - copies of any agreements the HOA has with third parties, e.g. rental, management, hotel-service or amenity agreements

### Commercial space

Uses the agencies' own calculation (Fannie B4-2.1-03, Freddie 5701.3(d)):
**total non-residential sq ft ÷ total sq ft of the project or building**, above and below grade. Over 35% is a red flag. The math is shown.
- Included: retail and restaurants, privately owned space such as membership gyms, and commercial space owned through a separate association.
- Both agencies count rental apartments and hotels in the project as commercial, and both leave out commercial parking.
- Not included: amenities only for residents.
- Over 25% in a flood zone, counting commercial parking: Note about the flood policy type (see the insurance rules).

### Amenities and ownership

From Form 1076 and the guides' lists of project types they don't accept. Each is a red flag unless noted:
- owners must join or pay for amenities that an outside party owns
- unit owners aren't the only owners and users of the common areas. If they are only shared with other residential
  associations under a written agreement, it is a potential red flag
- continuing care communities
- one deed covering more than one separate home
- deed or resale restrictions (potential red flag)

### New construction

- Uses Fannie B4-2.2-02 and Freddie 5701.6, including at least 50% of units sold or under contract to primary or second-home buyers. For phased projects, the subject phase is counted together with all prior phases.
- One building can't have more than one legal phase, and the unit's phase and all earlier ones must be finished except for buyer choices.
- Fannie Mae also needs a certificate of occupancy, and a guarantee that any unfinished work will be completed.
- Freddie Mac needs the developer to pay dues on unsold units once other owners are paying.
- Developer or seller incentives are a potential red flag.
- The lender must review a new project's legal documents (Note).
- Always shows: "Some lenders have their own, different requirements for new projects (overlays), such as a different presale percentage. Check with your lender."

### HOA master insurance

These questions are asked in the Insurance section. The answers feed the Fannie B7 / Freddie 4703 rules below.

| Question | If... | Result | Note / lender may request (from insurance provider unless noted) |
|---|---|---|---|
| Policy term: start date and end date | Always | Shown on results | "Master policy term: [start] – [end]." |
| | End date is before today | Potential red flag | "Master policy has expired. The lender may ask for the renewal declarations page." |
| | Ends within 30 days of today (editable in `rules.yaml`) | Potential red flag | "Master policy expires within 30 days. The lender may ask for the renewal declarations page." |
| | Start date is after today | Needs more information | "Policy isn't in effect yet. The lender may ask for the current policy." |
| Does it cover common areas **only**, not the residential buildings? | Yes, and the project is all detached units | Note. Consistent with a waived detached project | "A common-areas-only policy may be evidence of a solely detached condominium, where no project review is required. Each owner insures their own building. The lender may require an **HO-3** (walls-out policy) on the unit." Request from: borrower's agent |
| | Yes, and it is not all detached, or that is unknown | Potential red flag | "The HOA is not insuring the residential buildings. An **HO-3** may be required for the unit, if the HOA's legal documents require owners to insure their own buildings (Fannie B7-3-03, Freddie 4703.2(b)(ii)). The lender may ask for the declaration or CC&Rs (from the HOA) and the HO-3 (from the borrower's agent)." |
| Are there sub-limits, e.g. on wind, water damage or a specific building? | Yes | Potential red flag | "Sub-limits may mean coverage is below 100% of replacement cost, or a required peril is limited. The lender may ask for the sub-limit schedule and the insurer's replacement-cost estimate." |
| Is there a per-unit deductible? How much? | Over $50,000 | Red flag | "Per-unit deductible exceeds $50,000 (Fannie B7-3-03, Freddie 4703.2)." |
| | Any per-unit deductible | Potential red flag | "The borrower will need an HO-6 that covers the per-unit deductible." Request from: the borrower's insurance agent |
| Does it show ERC or GRC? | Either one | Counts as proof of 100% replacement cost | Both agencies accept ERC or GRC as evidence (Fannie B7-3-03, Freddie 4703.2(b)) |
| Is it a "pooled" policy, or does it insure other unaffiliated associations? | Yes | Potential red flag | Fannie: each project needs its own dedicated limit. Freddie: its own limit **and** deductible, with each HOA named insured. The lender may ask for the full policy and the schedule of limits per association. |

**Acronyms and glossary.** These appear as help text beside each question and in the "About" page:
- ERC = Extended Replacement Cost
- GRC = Guaranteed Replacement Cost
- RCV = Replacement Cost Value
- ACV = Actual Cash Value
- RCE = Replacement Cost Estimate
- RCBAP = Residential Condominium Building Association Policy
- NFIP = National Flood Insurance Program
- SFHA = Special Flood Hazard Area
- HO-6 = interior unit owner policy, also called walls-in
- HO-3 = a homeowner policy covering the whole structure, also called walls-out. Used when the HOA doesn't insure the buildings.
- CGL / GL = (Commercial) General Liability
- PERS = Project Eligibility Review Service
- CPM = Condo Project Manager

### Fannie Mae insurance rules (B7-3 and B7-4)

These are the candidate insurance rules. Each is checked by the project owner before it goes into `rules.yaml`.

| Rule | Section | Likely tier | Lender may request (from) |
|---|---|---|---|
| Insurer rated AM Best B or better, Demotech A, KBRA BBB or S&P BBB (meeting one is enough) | B7-3-01 | Red flag if no rating qualifies | Declarations page (insurance provider) |
| Master policy covers common elements **and** residential structures (unless the legal docs require individual property policies for each unit) | B7-3-03 | See the common-areas-only rows above | Master policy or certificate showing the subject unit (insurance provider) |
| All required perils covered, e.g. windstorm or named storm, water damage, sinkhole. An excluded peril needs a stand-alone policy | B7-3-03 | Red flag | Policy exclusions page; a separate wind or other policy (insurance provider) |
| Coverage = 100% of replacement cost, replacement-cost settlement (roofs may be ACV) | B7-3-03 | Red flag | RCE, guaranteed or extended RC endorsement, or insurer statement (insurance provider) |
| Deductible ≤ 5% of the coverage amount per occurrence, and ≤ $50,000 per unit. Each peril's deductible is checked on its own | B7-3-03 | Red flag | Deductible schedule; deductible buy-back policy if one is used (insurance provider) |
| Per-unit deductible means the borrower needs an HO-6 that covers it | B7-3-03/04 | Potential | HO-6 (borrower's agent) |
| Building ordinance or law coverage A, B and C (not needed if it can't be obtained) | B7-3-03 | Potential | Endorsement or insurer letter saying it can't be obtained (insurance provider) |
| Boiler or equipment breakdown, if there is central heating or cooling: lesser of $2M or the building's replacement cost | B7-3-03 | Red flag | Endorsement (insurance provider) |
| Condominium Association Coverage Form: insurance trustee, waiver of subrogation, unit-owner primary | B7-3-03 | Potential | Policy form or endorsement (insurance provider) |
| Policy shared with unaffiliated projects: OK only with a dedicated limit for each project | B7-3-03 | Potential | Full policy plus the schedule of limits (insurance provider) |
| HOA is the named insured | B7-3-08 | Potential | Declarations page (insurance provider) |
| Flood (zone A or V): RCBAP covering the subject building, at the lesser of 80% of RC or the NFIP per-unit max. Over 25% commercial means an RCBAP equivalent is needed. Contents covered | B7-3-06 | Red flag | Flood policy declarations; flood determination (insurance provider) |
| Flood, 5+ attached units: the HOA's policy meets the 80% test, but the unit's share is less than the one-to-four unit rules need | B7-3-06; Freddie 4703.3 | Potential | Borrower's own flood policy for the difference (borrower's agent) |
| Flood, 2–4 units or detached: one-to-four unit rules apply instead of the 80% test | B7-3-06; Freddie 4703.3 | Potential | Flood policy for the unit (borrower's agent) |
| Flood deductible over the NFIP maximum for condo buildings ($25,000; confirm in FEMA's current manual) | B7-3-06; Freddie 4703.3 | Red flag | Flood policy declarations (insurance provider) |
| Community not in NFIP while the building is in an SFHA | B7-3-06 | Red flag | Flood certificate (lender) |
| General liability of $1M or more per occurrence, with separation of insureds | B7-4-01 | Red flag | GL certificate (insurance provider) |
| Fidelity/crime, if 21+ units: 3 months of total assessments if financial controls are in place, otherwise the maximum funds held. Must cover the management agent. The state statute is accepted instead | B7-4-02 | Red flag | Fidelity certificate; management company's controls (insurance provider / management company) |

Waived projects still get the property and flood checks, but do not need general liability or fidelity insurance. Fidelity is also not needed at 20 units or fewer.
Unit owner HO-6 rules (B7-3-04) are about the borrower, not the project. They appear only as a "Typically requested" note.

### Freddie Mac insurance rules (Chapter 4703)

Most of Freddie's rules match Fannie's. These are the differences:

| Topic | Fannie (B7) | Freddie (4703) |
|---|---|---|
| AM Best minimum | **B** | **B+** |
| Non-admitted insurer | not addressed | Allowed if AM Best A or S&P AA- |
| State insurance pool (FAIR plan, citizens-type) | Only if no other coverage can be obtained (B7-3-01) | **Acceptable** (4703.1(c)) |
| Required perils | Lists 15 perils (Broad form), including water damage and sinkhole | "Special coverage form or equivalent". Localized perils such as sinkhole, mine subsidence or landslide are needed only if known (4703.4) |
| Building ordinance or law | Not required if unobtainable | Not required if unobtainable **or if the building is legally conforming** |
| Equipment breakdown | Required if central heating or cooling | Same, but only "if available in the market" |
| Shared (blanket) policy for multiple projects | Dedicated limit per project | Dedicated limit **and dedicated deductible** per project, and each HOA named insured. Defines "affiliated" (same master association or shared facilities) |
| Flood contents coverage (HOA) | Lesser of 100% of RCV or NFIP max | Lesser of **ACV** or NFIP max |
| Flood, unmapped area | not addressed | Flood insurance is required if the lender knows of a flood risk |
| General liability | $1M per occurrence, separation of insureds | Same, plus it must be **occurrence-based** and cover **public ways** |
| Fidelity | Management company must be covered under the HOA policy (its own policy alone doesn't count) | Management firm must be covered: either **its own evidence of coverage** or under the HOA policy |

The same for both:
- replacement-cost coverage at 100% of RCV
- roofs may be ACV
- deductible ≤5% per occurrence and ≤$50k per unit, with buy-back allowed
- the condo association coverage form
- flood RCBAP at the lesser of 80% of RC or the NFIP per-unit max, with the 25% commercial rule
- a red flag when the community does not participate in the NFIP
- GL and fidelity exempt for waived projects
- fidelity exempt at 20 units or fewer, or when ≤$5,000 is needed
- the 3-months-of-dues formula with financial controls
- state fidelity law accepted

Freddie also requires the HOA budget to fund insurance deductibles (5701.5).

### Fidelity / crime / employee dishonesty calculator

**Inputs.** Most of these are reused from earlier answers.
- total units
- total annual HOA assessment income from the budget. Dues only, not other income.
- whether the HOA or management company follows at least one of the listed financial controls:
  - separate operating and reserve accounts, with bank statements sent directly to the HOA
  - the management company keeps separate accounts per HOA and has no authority over the reserve account
  - two board members must sign reserve checks
- the most money the HOA and the management company hold at any one time (operating plus reserve balances), if known
- the fidelity coverage amount shown on the insurance certificate
- whether the policy covers the management company, or the management company has its own policy

**Is it required?** It is not required when:
- the project is waived or exempt, or
- the project has 20 units or fewer, or
- the calculated amount is $5,000 or less.

Both agencies use these same exemptions (Fannie B7-4-02, Freddie 4703.6).

**Required amount:**
- With financial controls: **3 months of assessments** = annual assessment income ÷ 12 × 3. For Freddie Mac, the project documents must also require the control.
- Without controls: **the most funds held at any one time**. If that figure isn't known: Needs more information. The lender may ask for the latest operating and reserve account statements (from the management company).

The tool shows its working: "Annual assessments $240,000 ÷ 12 × 3 = $60,000 required. Policy shows $50,000. Short by $10,000."

| Situation | Result |
|---|---|
| Coverage is below the required amount | Red flag. The lender may ask for an increased fidelity limit (from the insurance provider) |
| The management company is not covered | Fannie: red flag, because the HOA's policy must cover the manager. Freddie: OK if the manager has its own policy. Otherwise a red flag |
| Coverage amount not known | Needs more information |
| Always | Note: "States with their own fidelity insurance laws may set a different requirement. Both agencies accept the state's rule. Check with your lender." |

### "Typically requested" list

Shown on every result, stored in `standard-requests.yaml`:
1. **Full review lender questionnaire.** Avoid limited or streamlined questionnaires.
2. **Full, HOA-approved budget.**
3. **Current HOA master insurance policy**, not expired, showing **property, liability and fidelity bond (crime)** coverage.
4. **Flood policy**, if the project is in a flood zone.
5. **Condotel check documents:** the four listed above.

Board minutes are requested only when repairs, special assessments or other issues come up, not on every project.

### Results: "Information used", editing and Re-evaluate

The results page has an **Information used** section, grouped by document: Questionnaire, Budget, Reserve study, Master insurance, Fidelity, Flood, and so on. Each row shows:

| Item | Value | Source | Status |
|---|---|---|---|
| Fidelity coverage | $50,000 | Insurance certificate, p. 2: "Employee Dishonesty $50,000" | Found in document |
| Annual assessments | $240,000 | Budget, p. 1 | Edited by you (was $24,000) |
| Reserve study date | 03/2022 | — | Entered by you |
| Budget year | — | Not found | Needs your answer |

- **Edit:** each value has an Edit button. A changed value is marked **"Edited by you"** and shows the original, so errors in what the app read are visible.
- **Re-evaluate button:**
  1. Uses every document added so far. Each one is read when it is added or replaced, and the results page links to that screen.
  2. **Keeps every value the user edited or typed.** Re-reading never overwrites a user's correction.
  3. Re-runs every rule for Fannie and Freddie and updates the results, flags, lender requests and fidelity calculation.
  4. Shows what changed, e.g. "2 results changed: Fidelity coverage is now 'No red flag'."
- **Print / PDF:** the printed results include the Information used table, so a reader can see exactly which figures the results were based on, and which ones were edited.

### Other guideline rules

| Topic | Fannie Mae | Freddie Mac |
|---|---|---|
| Review good for | 1 year established, 180 days new | Same |
| Priority lien for unpaid dues | Generally no more than 6 months | No month limit found in Chapter 5701 |
| HOA business income | Non-incidental over 10% of budgeted income (15% for certain sources) | Commercial parking income over 10% |
| Insurance deductibles | No budget rule noted | Budget must fund deductible amounts |
| Terminating or insolvent projects | Red flag | Red flag |
| Any condotel red flag for Freddie Mac | Also a red flag. B4-2.1-03 says so | Red flag |

## Guide versions used

| Guide | Version |
|---|---|
| Fannie Mae Selling Guide, B4-2, B7-3 and B7-4 | Published November 4, 2026. Read again December 22, 2026 (published December 9, 2026) |
| Freddie Mac Guide, Chapters 5701–5704 | As of November 2, 2026. Sections 5701.1–5701.3 and 5701.5–5701.7 read again online December 22, 2026 |
| Freddie Mac Guide, Chapter 4703 | Read online December 22, 2026 |
| Form 1076 / Form 476 | March 2016, with the December 2021 addendum |

## How it will be built

Plain HTML, CSS and JavaScript. No framework, no build step and no server. PDF.js, a free PDF reader, is stored with the
site so documents can be read in the browser. It will be hosted on GitHub Pages.

| Data file | Holds |
|---|---|
| `rules.yaml` | Every rule, tagged Fannie, Freddie or Both. See [RULES-TEMPLATE.md](RULES-TEMPLATE.md) |
| `questions.yaml` | Each question, written once and shared by many rules |
| `calculations.yaml` | Numbers worked out from the answers, such as developer units that count |
| `project-types.yaml` | How the project type and review waiver are worked out for each agency |
| `guides.yaml` | Guide version dates, the disclosure and the structural documents notice |
| `standard-requests.yaml` | The "Typically requested" list |
| `samples/test-projects.yaml` | Made-up projects and the results they should give |

| App file | Does |
|---|---|
| `index.html`, `styles.css`, `js/app.js` | The screens |
| `js/engine.js`, `js/expression.js` | Work out the project type and run every rule |
| `js/documents.js`, `js/pdf.js`, `js/find.js` | Read PDFs, look for answers in them, and let the user check each one |
| `js/columns.js` | Picks the budget-year column when a budget shows several years side by side |
| `vendor/pdfjs/` | PDF.js, the free PDF reader stored with the site |
| `js/about.js` | The About page. Its word list and guide dates come from `guides.yaml` |
| `js/yaml.js`, `js/check-files.js` | Read the data files, and point out mistakes in them by name or line |
| `tests.html` | Runs the made-up projects. Open it after changing a rule |

If a data file has a mistake, the app says so and won't screen a project until it is fixed.

## Build phases

| Phase | Work | Done when |
|---|---|---|
| 0. Setup | Plan, rules template, private repo | The owner has reviewed both documents |
| 1. Rules | Write every rule and question | The owner has checked each rule against the guides |
| 2. Questions and checks | Questionnaire and rule checking, typed answers only | Made-up test projects give the expected results |
| 3. Results | Full results page (Phase 2 has a plain first version), editing, Re-evaluate, print | A full screening can be done and printed |
| 4. Document reading | Uploads and pre-filled answers | Made-up sample PDFs are read correctly, and unclear ones prompt the user |
| 5. Polish and testing | Plain wording, design, phones | A loan officer or realtor can use it without help |
| 6. Publish | Check for private data, make the repo public, turn on GitHub Pages | The live link works |
| 7. LinkedIn | Add the live link and the repo to the owner's profile | Posted by the owner |

## Open items

1. **PERS unit count.** B4-2.2-01 says more than 4 units and B4-2.2-04 says more than 10. The tool uses the stricter one.
