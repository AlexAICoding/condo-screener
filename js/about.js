// The About page: how the tool works, which guides it follows, and what the short forms mean.
import { h } from "./dom.js";
import { loadedDisclosure } from "./home.js";
import { state } from "./state.js";

export function aboutPage() {
  const { versions, glossary } = state.data.guides;
  const { rules } = state.data;
  const checked = rules.filter((r) => r.owner_checked === "yes").length;
  return [
    h("h1", {}, "About this tool"),
    h("p", { class: "lead" }, "Condo Screener helps loan officers and realtors see what a lender may question about a condo project before they ask."),
    checked < rules.length ? h("p", { class: "notice" }, `This tool is still being tested. Rules that come from the guides were compared with them online on ${versions.compared_online}, using AI. The project owner has personally checked ${checked} of the ${rules.length} rules.`) : null,
    h("h2", {}, "How it works"),
    h("ol", {},
      h("li", {}, "You add the PDFs you have, such as the condo questionnaire, budget or insurance. The tool looks for answers in them."),
      h("li", {}, `It compares those answers with ${rules.length} written rules based on the Fannie Mae and Freddie Mac guides.`),
      h("li", {}, "It shows a separate result for each agency, with the guide section, the math, and what a lender may ask for. You can correct any answer and run it again.")),
    h("p", {}, "It doesn't use AI. The same documents and answers on the same day always give the same result."),
    h("h2", {}, "What the results mean"),
    h("dl", {},
      term("Red flag found", "An answer doesn't meet a guide rule."),
      term("Potential red flag – review", "A lender may question this, or may need to make a judgment about it."),
      term("Needs more information", "A document you added should answer this, but the tool couldn't find or confirm the answer."),
      term("No red flags found in the documents reviewed", "None of the rules that could be checked raised a concern. A lender may still have its own concerns."),
      term("Not checked", "The rule needs a document you didn't add. This is listed for information and doesn't change the result."),
      term("Project review may be waived", "Small and detached projects may skip the full review. Some basic checks still apply.")),
    h("h2", {}, "What it doesn't cover"),
    h("ul", {},
      h("li", {}, "Documents you didn't add"),
      h("li", {}, "Scans, photos and handwriting, which it can't read"),
      h("li", {}, "Co-ops, and the borrower's own loan or credit"),
      h("li", {}, "A lender's own stricter rules, called overlays"),
      h("li", {}, "State laws, including those on HOA dues and insurance"),
      h("li", {}, "Whether a building is safe or a repair is critical")),
    h("h2", {}, "Guide versions"),
    h("dl", {},
      term("Fannie Mae Selling Guide", versions.fannie_date),
      term("Freddie Mac Guide", versions.freddie_date),
      term("Form 1076 / Form 476", versions.form_1076)),
    h("p", {}, "The guides change during the year, so check the current ones before relying on a result."),
    h("h2", {}, "Words and short forms"),
    h("dl", {}, (glossary || []).map((g) => term(g.term, g.meaning))),
    h("h2", {}, "Privacy"),
    h("p", {}, "Your answers and documents stay in this browser tab. The tool doesn't save them, send them anywhere or use cookies."),
    h("p", { class: "quiet" }, "This is an independent project. It isn't affiliated with or endorsed by Fannie Mae or Freddie Mac. PDFs are read with PDF.js, a free reader made by Mozilla (Apache 2.0 license)."),
    loadedDisclosure(),
  ].filter(Boolean);
}

const term = (name, meaning) => h("div", {}, h("dt", {}, name), h("dd", {}, meaning));
