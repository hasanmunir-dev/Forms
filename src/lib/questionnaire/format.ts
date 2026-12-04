import type { AnswerValue, QuestionConfig } from "./types";

/** Human-readable answer (option labels, not stored values). Used by the review screen and admin views. */
export function formatAnswer(q: QuestionConfig, value: AnswerValue | undefined): string {
  if (value === null || value === undefined || value === "" || (Array.isArray(value) && value.length === 0)) return "Not answered";
  const label = (v: string) => q.options?.find((o) => o.value === v)?.label ?? v;
  if (Array.isArray(value)) return value.map(label).join(", ");
  if (typeof value === "number") {
    const i = q.scale ? value - q.scale.min : -1;
    const lbl = q.type === "likert" ? q.scale?.labels?.[i] : undefined;
    return lbl ? `${value} – ${lbl}` : String(value);
  }
  if (q.type === "single_choice" || q.type === "dropdown" || q.type === "yes_no") {
    if (q.type === "yes_no" && !q.options?.length) return value === "yes" ? "Yes" : value === "no" ? "No" : value;
    return label(value);
  }
  return value;
}
