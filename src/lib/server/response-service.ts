import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { ApiError } from "./errors";
import { hashToken, readParticipantToken } from "./participant";
import { ensureQuestionnaireSynced, type SyncedQuestionnaire } from "./questionnaire-sync";

export type CurrentResponse = {
  participantId: string;
  email: string | null;
  name: string | null;
  responseId: string;
  status: "in_progress" | "completed";
  startedAt: string;
  synced: SyncedQuestionnaire;
};

/** Resolves the participant (from the httpOnly cookie) and their response for the live questionnaire. */
export async function getCurrentResponse(): Promise<CurrentResponse | null> {
  const token = await readParticipantToken();
  if (!token) return null;
  const db = supabaseAdmin();
  const p = await db.from("participants").select("id, email, full_name").eq("token_hash", hashToken(token)).maybeSingle();
  if (p.error) throw p.error;
  if (!p.data) return null;

  const synced = await ensureQuestionnaireSynced();
  const r = await db
    .from("questionnaire_responses")
    .select("id, status, started_at")
    .eq("participant_id", p.data.id)
    .eq("questionnaire_id", synced.id)
    .maybeSingle();
  if (r.error) throw r.error;
  if (!r.data) return null;
  return {
    participantId: p.data.id,
    email: p.data.email,
    name: p.data.full_name,
    responseId: r.data.id,
    status: r.data.status,
    startedAt: r.data.started_at,
    synced,
  };
}

export async function requireInProgress(): Promise<CurrentResponse> {
  const cur = await getCurrentResponse();
  if (!cur) throw new ApiError(401, "No active questionnaire. Please start from the beginning.", "no_response");
  if (cur.status === "completed") throw new ApiError(409, "This questionnaire has already been submitted.", "already_completed");
  return cur;
}
