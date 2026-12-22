# Condo Screener

A free, rules-based screening tool for condominium projects. It compares project facts with the Fannie Mae and
Freddie Mac condo project guidelines, points out red flags, and lists what a lender may ask the HOA, its management
company or its insurance provider for.

**Status: rules drafted.** They still need to be checked against the current guides by the project owner. The app has not
been built yet.

- [PLAN.md](PLAN.md): what the tool will do and how it will be built
- [RULES-TEMPLATE.md](RULES-TEMPLATE.md): how each guideline rule is written
- [rules.yaml](rules.yaml): the guideline checks, with their guide sections
- [questions.yaml](questions.yaml): the questions the tool asks
- [samples/test-projects.yaml](samples/test-projects.yaml): made-up projects used to test the rules

## Disclosure

**Screening feedback only. This tool does not provide any eligibility decisions.** It does not determine whether a
condominium project is warrantable or non-warrantable, and its results are not a decision by Fannie Mae, Freddie Mac or
any lender. Lenders often have their own stricter guidelines (overlays). Always confirm with your lender, and check the
current guides.

This tool does not provide a structural assessment or decide whether a repair is critical. Any engineer's reports,
inspections or structural reserve studies should be provided to the lender for evaluation.

This is an independent project. It is not affiliated with or endorsed by Fannie Mae or Freddie Mac.

## Privacy

This repository contains no real loan, borrower or project data. All examples are made up. The finished app will read
documents in the user's own browser and will not save or send them.
