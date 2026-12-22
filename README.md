# Condo Screener

A free, rules-based screening tool for condominium projects. Add the PDFs you have, such as the condo questionnaire,
budget or insurance. It reviews only those documents, compares them with the Fannie Mae and
Freddie Mac condo project guidelines, points out red flags, and lists what a lender may ask the HOA, its management
company or its insurance provider for.

**Try it: https://alexaicoding.github.io/condo-screener/**

**Status: being tested.** Every screen works. The rules were compared with the guides online on December 22, 2026,
using AI. The project owner is still checking them personally, and the About page shows how many are done.

- [PLAN.md](PLAN.md): what the tool will do and how it will be built
- [RULES-TEMPLATE.md](RULES-TEMPLATE.md): how each guideline rule is written
- [rules.yaml](rules.yaml): the guideline checks, with their guide sections
- [questions.yaml](questions.yaml): the answers the tool looks for in documents
- [samples/test-projects.yaml](samples/test-projects.yaml): made-up projects used to test the rules
- [samples/document-tests.yaml](samples/document-tests.yaml): made-up PDFs used to test document reading

## Reading documents

The tool looks for answers in PDFs of the condo questionnaire, budget, reserve study, and insurance. It uses fixed
search patterns, not AI. Form 1076 can be read whether it was filled in on a computer or printed to PDF afterward. Clear
answers are used right away, each with its page number and an Edit button. If the tool isn't sure, it asks the user to
pick. A document that wasn't added is never asked for. Rules that need one are listed as not checked. Scans, photos and
handwriting can't be read. PDFs are opened by [PDF.js](vendor/pdfjs/) (version 6.5.438, Apache 2.0 license), which is stored in this repository.

## Opening it on your own computer

In Terminal, from this folder:

```bash
python3 -m http.server 8123 --bind 127.0.0.1
```

Then open `http://localhost:8123` in a browser. After changing a rule, open `http://localhost:8123/tests.html` to check it.

## Disclosure

**Screening feedback only. This tool does not provide any eligibility decisions.** It does not determine whether a
condominium project is warrantable or non-warrantable, and its results are not a decision by Fannie Mae, Freddie Mac or
any lender. Lenders often have their own stricter guidelines (overlays). Always confirm with your lender, and check the
current guides.

This tool does not provide a structural assessment or decide whether a repair is critical. Any engineer's reports,
inspections or structural reserve studies should be provided to the lender for evaluation.

This is an independent project. It is not affiliated with or endorsed by Fannie Mae or Freddie Mac.

## Privacy

This repository contains no real loan, borrower or project data. All examples are made up. Answers and documents
stay in the user's own browser. They are not saved or sent anywhere, and closing the page erases them.
