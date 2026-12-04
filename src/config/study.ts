import type { StudyConfig } from "@/lib/questionnaire/types";

/**
 * Study-level copy. Adapted from the research paper (Sections 1.2, 3.1, 3.3, 3.5 and
 * the Appendix consent note). The study now invites participants worldwide and from
 * all technical roles, so the paper's Lahore-only population wording is broadened here.
 * The paper's consent note says "about 5 minutes"; the expanded questionnaire needs longer.
 * Bump `consentVersion` whenever consent wording changes.
 */
export const study: StudyConfig = {
  title: "The Impact of Generative AI Tools on the Quality of Technical Documentation",
  shortTitle: "Generative AI & Technical Documentation Survey",
  intro:
    "People now use tools such as ChatGPT, Claude, Gemini, GitHub Copilot and Cursor to write README files, API guides, specifications and code comments. We know these tools make writing faster, but much less is known about whether they make documentation better, especially where English is a second language.",
  purpose:
    "This study looks at how people who build and work with software use generative AI for technical documentation, and how they judge the quality of the documents these tools help them produce.",
  participants:
    "Anyone, anywhere, who builds or works with software: developers, software engineers, ML and AI engineers, data analysts, product and project managers, technical writers, students and others. You do not need to use AI to take part.",
  estimatedMinutes: 8,
  consentVersion: "2026-12-v2",
  consentPoints: [
    "This survey is part of an academic research paper on AI and technical documentation.",
    "Participation is voluntary. You can stop at any time, and you may skip optional questions.",
    "We ask for your name and email only to make sure each person takes part once and to keep your unfinished answers on your own device until you submit. They are visible only to the researcher and are never shared or sent to analytics services.",
    "Your answers are used only for this academic study and reported in aggregate, never with your name or email.",
  ],
  dataCollectedNote: [
    "To measure how long questions take and to improve the survey, we record anonymous interaction data (for example, which question you are on and how long it was open) together with your answers.",
    "We also record your device type, browser and the website you arrived from. We do not collect your IP address or precise location.",
  ],
};
