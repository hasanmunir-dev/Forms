import { emailKey } from "@/lib/email";
import { answerSchemaFor, isAnswered } from "./logic";
import type { AnswerMap, QuestionnaireConfig } from "./types";

/**
 * Browser-side draft. Until the participant submits, their answers exist ONLY here
 * (localStorage), keyed by normalised email, so closing the tab and returning with
 * the same email restores them. Nothing is written to the database before submit.
 */
export type Draft = {
  v: 1;
  updatedAt: string;
  answers: AnswerMap;
  /** Edits made after a question was first answered; sent on submit for analysis. */
  changes: Record<string, number>;
};

const PREFIX = "rq:draft:v1:";
export const IDENTITY_KEY = "rq:identity";

const keyFor = (email: string) => PREFIX + emailKey(email);

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null; // storage blocked (private mode, policy)
  }
}

/** Keeps only answers that still exist in the questionnaire and still pass its rules. */
export function sanitiseDraft(config: QuestionnaireConfig, raw: unknown): Draft | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<Draft>;
  if (r.v !== 1 || !r.answers || typeof r.answers !== "object") return null;
  const answers: AnswerMap = {};
  for (const q of config.questions) {
    const v = (r.answers as AnswerMap)[q.id];
    if (v === undefined || !isAnswered(v)) continue;
    if (answerSchemaFor({ ...q, required: true }).safeParse(v).success) answers[q.id] = v;
  }
  const changes: Record<string, number> = {};
  for (const [k, n] of Object.entries(r.changes ?? {})) if (k in answers && Number.isFinite(n) && n > 0) changes[k] = Math.min(Math.floor(n), 500);
  return { v: 1, updatedAt: typeof r.updatedAt === "string" ? r.updatedAt : new Date(0).toISOString(), answers, changes };
}

export function loadDraft(config: QuestionnaireConfig, email: string): Draft | null {
  const s = storage();
  if (!s || !email) return null;
  try {
    const raw = s.getItem(keyFor(email));
    return raw ? sanitiseDraft(config, JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function saveDraft(email: string, answers: AnswerMap, changes: Record<string, number>): boolean {
  const s = storage();
  if (!s || !email) return false;
  try {
    const draft: Draft = { v: 1, updatedAt: new Date().toISOString(), answers, changes };
    s.setItem(keyFor(email), JSON.stringify(draft));
    return true;
  } catch {
    return false; // quota exceeded or blocked: the in-memory answers still work for this tab
  }
}

export function clearDraft(email: string): void {
  const s = storage();
  if (!s || !email) return;
  try {
    s.removeItem(keyFor(email));
    s.removeItem(IDENTITY_KEY);
  } catch {
    /* ignore */
  }
}

export function loadIdentity(): { name: string; email: string } | null {
  const s = storage();
  if (!s) return null;
  try {
    const v = JSON.parse(s.getItem(IDENTITY_KEY) ?? "null") as { name?: unknown; email?: unknown } | null;
    return v && typeof v.name === "string" && typeof v.email === "string" ? { name: v.name, email: v.email } : null;
  } catch {
    return null;
  }
}

export function saveIdentity(name: string, email: string): void {
  try {
    storage()?.setItem(IDENTITY_KEY, JSON.stringify({ name, email }));
  } catch {
    /* ignore */
  }
}
