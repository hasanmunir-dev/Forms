/**
 * Questionnaire configuration types. The rendering engine, the server-side
 * answer validation and the database sync all consume these types, so a
 * questionnaire can change without touching any of them.
 */

export const QUESTION_TYPES = [
  "short_text",
  "long_text",
  "single_choice",
  "multiple_choice",
  "dropdown",
  "likert",
  "yes_no",
  "number",
  "date",
  "rating",
] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

export type QuestionOption = {
  value: string;
  label: string;
  /** Selecting this option clears every other option (e.g. "None"). Multiple choice only. */
  exclusive?: boolean;
};

export type ScaleConfig = {
  min: number;
  max: number;
  minLabel: string;
  maxLabel: string;
  /** Optional per-point labels, index 0 = min. */
  labels?: string[];
};

export type ValidationRules = {
  minLength?: number;
  maxLength?: number;
  min?: number;
  max?: number;
  step?: number;
  integer?: boolean;
  /** Multiple choice: bounds on how many options may be selected. */
  minSelected?: number;
  maxSelected?: number;
  /** Date questions: ISO yyyy-MM-dd bounds. */
  minDate?: string;
  maxDate?: string;
};

export type ConditionOperator = "equals" | "not_equals" | "includes" | "not_includes" | "answered";

export type Condition = {
  questionId: string;
  operator: ConditionOperator;
  value?: string;
};

export type QuestionConfig = {
  /** Stable unique key, e.g. "q_clarity". Never reuse for a different meaning. */
  id: string;
  sectionId: string;
  type: QuestionType;
  text: string;
  description?: string;
  required: boolean;
  options?: QuestionOption[];
  scale?: ScaleConfig;
  validation?: ValidationRules;
  /** Research variable / construct this question measures. */
  variable: string;
  /** Research questions or paper sections the question maps to. */
  objectives: string[];
  /** Shown only when ALL conditions hold. */
  showIf?: Condition[];
  /** UI hint for number questions. */
  ui?: "input" | "slider";
  placeholder?: string;
  /** Provenance, shown in the admin Questions page. */
  origin: "original" | "new";
  originalNumber?: number;
  /** Why a new question exists / how an original was reworded. */
  rationale?: string;
};

export type SectionConfig = {
  id: string;
  title: string;
  description?: string;
};

export type QuestionnaireConfig = {
  slug: string;
  title: string;
  sections: SectionConfig[];
  questions: QuestionConfig[];
};

/** A stored answer value. `null` = skipped / not answered. */
export type AnswerValue = string | number | string[] | null;
export type AnswerMap = Record<string, AnswerValue>;

export type StudyConfig = {
  title: string;
  shortTitle: string;
  intro: string;
  purpose: string;
  participants: string;
  estimatedMinutes: number;
  consentVersion: string;
  consentPoints: string[];
  dataCollectedNote: string[];
};
