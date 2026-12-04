/**
 * Generates docs/QUESTIONNAIRE.md from src/config/questionnaire.ts so the
 * documentation can never drift from the live questionnaire.
 * Run: npm run docs:questionnaire
 */
import { writeFileSync } from "node:fs";
import { questionnaire } from "../src/config/questionnaire";

const TYPE: Record<string, string> = {
  short_text: "Short text", long_text: "Long text", single_choice: "Single choice", multiple_choice: "Multiple choice",
  dropdown: "Dropdown", likert: "Likert (5-pt)", yes_no: "Yes / No", number: "Number", date: "Date", rating: "Rating (5-pt)",
};
const esc = (s: string) => s.replace(/\|/g, "\|");
const qs = questionnaire.questions;
const out: string[] = [];

out.push("# Questionnaire: structure and research mapping", "");
out.push("> Generated from `src/config/questionnaire.ts` by `npm run docs:questionnaire`. Do not edit by hand.", "");
out.push(`**${qs.length} questions** (${qs.filter((q) => q.origin === "original").length} from the paper's Appendix, ${qs.filter((q) => q.origin === "new").length} added) in ${questionnaire.sections.length} sections.`, "");
out.push("The paper states four research questions (RQ1-RQ4) and **no formal hypotheses**; none were invented. \"Maps to\" refers to those RQs and to sections of the paper.", "");
out.push("Questions marked *conditional* are shown only to respondents who report using generative AI for documentation (they skip otherwise).", "");

for (const s of questionnaire.sections) {
  out.push(`## ${s.title}`, "", `${s.description ?? ""}`, "");
  out.push("| # | Question | Type | Req. | Variable | Maps to | Source |", "|---|---|---|---|---|---|---|");
  for (const q of qs.filter((x) => x.sectionId === s.id)) {
    const n = qs.indexOf(q) + 1;
    const src = q.origin === "original" ? `Paper Q${q.originalNumber}` : "**Added**";
    out.push(`| ${n} | ${esc(q.text)}${q.showIf ? " *(conditional)*" : ""} | ${TYPE[q.type]} | ${q.required ? "Yes" : "No"} | ${esc(q.variable)} | ${esc(q.objectives.join("; "))} | ${src} |`);
  }
  out.push("");
}

out.push("## Why each added question exists", "");
for (const q of qs.filter((x) => x.origin === "new")) {
  out.push(`- **Q${qs.indexOf(q) + 1} \`${q.id}\`** — ${q.rationale}`);
}
out.push("", "## Notes on original questions", "");
for (const q of qs.filter((x) => x.origin === "original" && x.rationale)) {
  out.push(`- **Q${qs.indexOf(q) + 1} \`${q.id}\`** (paper Q${q.originalNumber}) — ${q.rationale}`);
}
writeFileSync("docs/QUESTIONNAIRE.md", out.join("\n") + "\n");
console.log("wrote docs/QUESTIONNAIRE.md");
