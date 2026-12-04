import { questionnaire } from "@/config/questionnaire";
import { assertValidConfig } from "./logic";

assertValidConfig(questionnaire);

export { questionnaire };
export * from "./types";
export * from "./logic";

export function getQuestion(id: string) {
  return questionnaire.questions.find((q) => q.id === id);
}
export function getSection(id: string) {
  return questionnaire.sections.find((s) => s.id === id);
}
