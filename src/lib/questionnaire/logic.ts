import { z } from "zod";
import type { AnswerMap, AnswerValue, Condition, QuestionConfig, QuestionnaireConfig } from "./types";
import { QUESTION_TYPES } from "./types";

/* ───────────── visibility / skip logic ───────────── */

function conditionHolds(c: Condition, answers: AnswerMap): boolean {
  const v = answers[c.questionId];
  switch (c.operator) {
    case "answered":
      return isAnswered(v);
    case "equals":
      return v === c.value;
    case "not_equals":
      // An unanswered controlling question does not satisfy "not equals".
      return isAnswered(v) && v !== c.value;
    case "includes":
      return Array.isArray(v) && c.value !== undefined && v.includes(c.value);
    case "not_includes":
      return Array.isArray(v) && c.value !== undefined && !v.includes(c.value);
  }
}

export function isQuestionVisible(q: QuestionConfig, answers: AnswerMap): boolean {
  return !q.showIf || q.showIf.every((c) => conditionHolds(c, answers));
}

export function visibleQuestions(config: QuestionnaireConfig, answers: AnswerMap): QuestionConfig[] {
  return config.questions.filter((q) => isQuestionVisible(q, answers));
}

export function isAnswered(v: AnswerValue | undefined): boolean {
  if (v === null || v === undefined) return false;
  if (typeof v === "string") return v.trim().length > 0;
  if (Array.isArray(v)) return v.length > 0;
  return true;
}

/* ───────────── answer validation (shared by client + server) ───────────── */

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Zod schema for the *value* of one answer. Optional questions allow null. */
export function answerSchemaFor(q: QuestionConfig): z.ZodType<AnswerValue> {
  const v = q.validation ?? {};
  const optionValues = (q.options ?? []).map((o) => o.value);
  let base: z.ZodType<AnswerValue>;

  switch (q.type) {
    case "short_text":
    case "long_text": {
      let s = z.string().trim();
      if (v.minLength) s = s.min(v.minLength, `Please enter at least ${v.minLength} characters.`);
      s = s.max(v.maxLength ?? (q.type === "short_text" ? 200 : 5000), "That answer is too long.");
      base = q.required ? s.min(1, "This question is required.") : s;
      break;
    }
    case "single_choice":
    case "dropdown":
    case "yes_no": {
      const values = q.type === "yes_no" && optionValues.length === 0 ? ["yes", "no"] : optionValues;
      base = z.string().refine((x) => values.includes(x), "Please choose one of the options.");
      break;
    }
    case "multiple_choice": {
      const arr = z
        .array(z.string())
        .refine((a) => a.every((x) => optionValues.includes(x)), "Invalid option selected.")
        .refine((a) => new Set(a).size === a.length, "Duplicate options selected.");
      const exclusive = (q.options ?? []).filter((o) => o.exclusive).map((o) => o.value);
      base = arr
        .refine(
          (a) => !a.some((x) => exclusive.includes(x)) || a.length === 1,
          "That option cannot be combined with others.",
        )
        .refine((a) => !q.required || a.length >= Math.max(1, v.minSelected ?? 1), "Please select at least one option.")
        .refine((a) => v.maxSelected === undefined || a.length <= v.maxSelected, `Select at most ${v.maxSelected} options.`);
      break;
    }
    case "likert":
    case "rating": {
      const min = q.scale?.min ?? 1;
      const max = q.scale?.max ?? 5;
      base = z.number({ error: "Please choose a value." }).int().min(min).max(max);
      break;
    }
    case "number": {
      let n = z.number({ error: "Please enter a number." });
      if (v.integer) n = n.int("Please enter a whole number.");
      if (v.min !== undefined) n = n.min(v.min, `Must be at least ${v.min}.`);
      if (v.max !== undefined) n = n.max(v.max, `Must be at most ${v.max}.`);
      base = n;
      break;
    }
    case "date": {
      base = z
        .string()
        .regex(ISO_DATE, "Please choose a valid date.")
        .refine((s) => !Number.isNaN(Date.parse(s)), "Please choose a valid date.")
        .refine((s) => !v.minDate || s >= v.minDate, "That date is too early.")
        .refine((s) => !v.maxDate || s <= v.maxDate, "That date is too late.");
      break;
    }
  }

  // Optional questions may be skipped (null / empty). Required ones may not.
  if (q.required) return base;
  return z.union([z.null(), z.literal(""), z.array(z.never()).length(0), base]) as z.ZodType<AnswerValue>;
}

export type ValidationIssue = { questionId: string; message: string };

/**
 * Validates a full answer map against the config. Hidden questions are ignored
 * (and should be stripped with `pruneHiddenAnswers` before storing).
 */
export function validateAnswers(config: QuestionnaireConfig, answers: AnswerMap): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  for (const q of visibleQuestions(config, answers)) {
    const value = answers[q.id];
    if (!isAnswered(value)) {
      if (q.required) issues.push({ questionId: q.id, message: "This question is required." });
      continue;
    }
    const parsed = answerSchemaFor(q).safeParse(value);
    if (!parsed.success) {
      issues.push({ questionId: q.id, message: parsed.error.issues[0]?.message ?? "Invalid answer." });
    }
  }
  return issues;
}

/** Drops answers whose question is hidden by skip logic, iterating to a fixed point. */
export function pruneHiddenAnswers(config: QuestionnaireConfig, answers: AnswerMap): AnswerMap {
  let current = { ...answers };
  for (let i = 0; i < config.questions.length; i++) {
    const next: AnswerMap = {};
    for (const q of config.questions) {
      if (q.id in current && isQuestionVisible(q, current)) next[q.id] = current[q.id];
    }
    if (Object.keys(next).length === Object.keys(current).length) return next;
    current = next;
  }
  return current;
}

/** Normalises an empty answer to null so storage is consistent. */
export function normaliseAnswer(v: AnswerValue | undefined): AnswerValue {
  return isAnswered(v) ? (typeof v === "string" ? v.trim() : (v as AnswerValue)) : null;
}

/* ───────────── config integrity ───────────── */

const configSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string().min(1),
  sections: z.array(z.object({ id: z.string().min(1), title: z.string().min(1) }).loose()).min(1),
  questions: z.array(z.object({ id: z.string().regex(/^[a-z0-9_]+$/), type: z.enum(QUESTION_TYPES) }).loose()).min(1),
});

/** Throws with a readable message if the questionnaire config is inconsistent. */
export function assertValidConfig(config: QuestionnaireConfig): void {
  const parsed = configSchema.safeParse(config);
  if (!parsed.success) throw new Error(`Invalid questionnaire config: ${parsed.error.message}`);

  const sectionIds = new Set(config.sections.map((s) => s.id));
  const seen = new Set<string>();
  const problems: string[] = [];

  for (const q of config.questions) {
    if (seen.has(q.id)) problems.push(`duplicate question id "${q.id}"`);
    if (!sectionIds.has(q.sectionId)) problems.push(`${q.id}: unknown section "${q.sectionId}"`);
    if (["single_choice", "multiple_choice", "dropdown"].includes(q.type) && !q.options?.length)
      problems.push(`${q.id}: ${q.type} needs options`);
    if ((q.type === "likert" || q.type === "rating") && !q.scale) problems.push(`${q.id}: ${q.type} needs a scale`);
    if (new Set((q.options ?? []).map((o) => o.value)).size !== (q.options ?? []).length)
      problems.push(`${q.id}: duplicate option values`);
    for (const c of q.showIf ?? []) {
      // Conditions may only look backwards so the skip logic has no cycles.
      if (!seen.has(c.questionId)) problems.push(`${q.id}: showIf refers to "${c.questionId}" which is not defined earlier`);
    }
    seen.add(q.id);
  }
  if (problems.length) throw new Error(`Invalid questionnaire config:\n- ${problems.join("\n- ")}`);
}

/* ───────────── per-step schema (React Hook Form + zodResolver) ───────────── */

const REQUIRED_MESSAGE: Record<string, string> = {
  single_choice: "Please choose one option to continue.",
  dropdown: "Please choose one option to continue.",
  yes_no: "Please choose one option to continue.",
  multiple_choice: "Please select at least one option to continue.",
  likert: "Please choose a response to continue.",
  rating: "Please choose a rating to continue.",
  number: "Please enter a number to continue.",
  date: "Please choose a date to continue.",
  short_text: "Please enter an answer to continue.",
  long_text: "Please enter an answer to continue.",
};

/**
 * Schema for a single question's form: `{ value }`. Used with `zodResolver` so the
 * client form and the server share exactly the same rules.
 */
export function stepSchemaFor(q: QuestionConfig) {
  const inner = answerSchemaFor({ ...q, required: true });
  return z.object({
    value: z.unknown().superRefine((val, ctx) => {
      if (!isAnswered(val as AnswerValue)) {
        if (q.required) ctx.addIssue({ code: "custom", message: REQUIRED_MESSAGE[q.type] ?? "This question is required." });
        return;
      }
      const r = inner.safeParse(val);
      if (!r.success) ctx.addIssue({ code: "custom", message: r.error.issues[0]?.message ?? "Invalid answer." });
    }),
  });
}
