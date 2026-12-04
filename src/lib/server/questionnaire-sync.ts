import "server-only";
import { createHash } from "node:crypto";
import { questionnaire } from "@/lib/questionnaire";
import { supabaseAdmin } from "@/lib/supabase/admin";

export type SyncedQuestionnaire = {
  id: string;
  version: number;
  /** question config key → database uuid */
  questionIds: Record<string, string>;
};

/** Stable hash of everything that affects meaning: wording, options, rules, order. */
export function configHash(): string {
  const stable = JSON.stringify({
    slug: questionnaire.slug,
    sections: questionnaire.sections,
    questions: questionnaire.questions.map((q) => {
      // Provenance/notes do not change what a participant sees, so they do not change the version.
      const meaning: Record<string, unknown> = { ...q };
      delete meaning.rationale;
      delete meaning.origin;
      delete meaning.originalNumber;
      return meaning;
    }),
  });
  return createHash("sha256").update(stable).digest("hex");
}

let memo: { hash: string; value: SyncedQuestionnaire } | undefined;

/**
 * Ensures the current config exists in the database as an immutable questionnaire
 * VERSION and returns its ids. Editing the config produces a new version, so old
 * answers keep pointing at the old wording.
 */
export async function ensureQuestionnaireSynced(): Promise<SyncedQuestionnaire> {
  const hash = configHash();
  if (memo?.hash === hash) return memo.value;

  const db = supabaseAdmin();
  const existing = await db.from("questionnaires").select("id, version").eq("config_hash", hash).maybeSingle();
  if (existing.error) throw existing.error;

  let qid: string;
  let version: number;

  if (existing.data) {
    qid = existing.data.id;
    version = existing.data.version;
  } else {
    const latest = await db
      .from("questionnaires")
      .select("version")
      .eq("slug", questionnaire.slug)
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (latest.error) throw latest.error;
    version = (latest.data?.version ?? 0) + 1;

    const created = await db
      .from("questionnaires")
      .insert({ slug: questionnaire.slug, version, config_hash: hash, title: questionnaire.title })
      .select("id")
      .single();
    if (created.error) {
      // Another instance may have created it concurrently.
      const retry = await db.from("questionnaires").select("id, version").eq("config_hash", hash).maybeSingle();
      if (!retry.data) throw created.error;
      qid = retry.data.id;
      version = retry.data.version;
    } else {
      qid = created.data.id;
      const sections = await db
        .from("questionnaire_sections")
        .insert(
          questionnaire.sections.map((s, i) => ({
            questionnaire_id: qid,
            key: s.id,
            title: s.title,
            description: s.description ?? null,
            position: i,
          })),
        )
        .select("id, key");
      if (sections.error) throw sections.error;
      const sectionId = Object.fromEntries(sections.data.map((s) => [s.key, s.id]));

      const qs = await db
        .from("questions")
        .insert(
          questionnaire.questions.map((q, i) => ({
            questionnaire_id: qid,
            section_id: sectionId[q.sectionId],
            key: q.id,
            type: q.type,
            text: q.text,
            description: q.description ?? null,
            required: q.required,
            position: i,
            variable: q.variable,
            objectives: q.objectives,
            origin: q.origin,
            config: q,
          })),
        )
        .select("id, key");
      if (qs.error) throw qs.error;
      const idByKey = Object.fromEntries(qs.data.map((q) => [q.key, q.id]));

      const options = questionnaire.questions.flatMap((q) =>
        (q.options ?? []).map((o, i) => ({ question_id: idByKey[q.id], value: o.value, label: o.label, position: i })),
      );
      if (options.length) {
        const inserted = await db.from("question_options").insert(options);
        if (inserted.error) throw inserted.error;
      }
    }
  }

  const qs = await db.from("questions").select("id, key").eq("questionnaire_id", qid);
  if (qs.error) throw qs.error;
  const value: SyncedQuestionnaire = {
    id: qid,
    version,
    questionIds: Object.fromEntries(qs.data.map((q) => [q.key, q.id])),
  };
  memo = { hash, value };
  return value;
}
