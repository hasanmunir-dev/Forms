import { z } from "zod";
import { study } from "@/config/study";
import { emailKey } from "@/lib/email";
import { ApiError, readJson, withErrorHandling } from "@/lib/server/errors";
import { recordServerEvent } from "@/lib/server/events";
import { hashToken, newToken, pseudonym, setParticipantToken } from "@/lib/server/participant";
import { ensureQuestionnaireSynced } from "@/lib/server/questionnaire-sync";
import { rateLimit } from "@/lib/server/rate-limit";
import { supabaseAdmin } from "@/lib/supabase/admin";

const bodySchema = z.object({
  sessionId: z.uuid(),
  name: z.string().trim().min(2, "Please enter your name.").max(100),
  email: z.string().trim().max(254).pipe(z.email("Please enter a valid email address.")),
  consent: z.object({
    accepted: z.literal(true, { error: "Consent is required to take part." }),
    version: z.string(),
    thirdPartyAnalytics: z.boolean(),
  }),
});

/**
 * Starts or resumes a response for an email address.
 *  - One participant (and so one response) per normalised email: an email that has
 *    already submitted is refused with `already_submitted`.
 *  - Answers are NOT stored here or while answering; the draft lives in the browser
 *    and is sent once on submit.
 *  - The cookie token is (re)issued for the email's participant, so the same person
 *    can come back from a cleared browser with the same email.
 */
export const POST = withErrorHandling(async (req) => {
  rateLimit(req, "start", 20, 60_000);
  const { sessionId, name, email, consent } = await readJson(req, bodySchema);
  if (consent.version !== study.consentVersion) throw new ApiError(409, "The study information has changed. Please reload the page.", "consent_outdated");

  const key = emailKey(email);
  const db = supabaseAdmin();
  const settings = await db.from("app_settings").select("value").eq("key", "collection_open").maybeSingle();
  const closed = settings.data?.value === false;

  const session = await db.from("questionnaire_sessions").select("id, referrer_source, device_category, browser, os").eq("id", sessionId).maybeSingle();
  if (session.error) throw session.error;
  if (!session.data) throw new ApiError(404, "Unknown session.", "unknown_session");

  const synced = await ensureQuestionnaireSynced();

  const found = await db.from("participants").select("id").eq("email_key", key).maybeSingle();
  if (found.error) throw found.error;
  let participantId = found.data?.id as string | undefined;

  if (participantId) {
    const done = await db
      .from("questionnaire_responses")
      .select("id")
      .eq("participant_id", participantId)
      .eq("questionnaire_id", synced.id)
      .eq("status", "completed")
      .maybeSingle();
    if (done.error) throw done.error;
    if (done.data) throw new ApiError(409, "This email address has already been used to submit the questionnaire. Each email can take part once.", "already_submitted");
  }
  if (closed) throw new ApiError(403, "This survey is no longer accepting responses.", "closed");

  // Issue a fresh cookie token for this email's participant (only its hash is stored).
  const token = newToken();
  if (participantId) {
    const upd = await db
      .from("participants")
      .update({ token_hash: hashToken(token), full_name: name, email, last_seen_at: new Date().toISOString() })
      .eq("id", participantId);
    if (upd.error) throw upd.error;
  } else {
    const created = await db
      .from("participants")
      .insert({ token_hash: hashToken(token), full_name: name, email, email_key: key })
      .select("id")
      .single();
    if (created.error) {
      // Double-click race: the other request created it first.
      const again = await db.from("participants").select("id").eq("email_key", key).maybeSingle();
      if (!again.data) throw created.error;
      participantId = again.data.id as string;
      await db.from("participants").update({ token_hash: hashToken(token) }).eq("id", participantId);
    } else {
      participantId = created.data.id as string;
    }
  }
  await setParticipantToken(token);

  const existing = await db
    .from("questionnaire_responses")
    .select("id")
    .eq("participant_id", participantId)
    .eq("questionnaire_id", synced.id)
    .maybeSingle();
  if (existing.error) throw existing.error;

  let responseId = existing.data?.id as string | undefined;
  const resumed = Boolean(responseId);
  if (!responseId) {
    const created = await db
      .from("questionnaire_responses")
      .insert({
        questionnaire_id: synced.id,
        participant_id: participantId,
        consent_version: consent.version,
        third_party_analytics: consent.thirdPartyAnalytics,
        device_category: session.data.device_category,
        browser: session.data.browser,
        os: session.data.os,
        referrer_source: session.data.referrer_source,
      })
      .select("id")
      .single();
    if (created.error) {
      const again = await db.from("questionnaire_responses").select("id").eq("participant_id", participantId).eq("questionnaire_id", synced.id).maybeSingle();
      if (!again.data) throw created.error;
      responseId = again.data.id as string;
    } else {
      responseId = created.data.id as string;
    }
  } else {
    await db.from("questionnaire_responses").update({ last_activity_at: new Date().toISOString() }).eq("id", responseId);
  }

  await db.from("questionnaire_sessions").update({ participant_id: participantId, response_id: responseId }).eq("id", sessionId);

  // Events carry the pseudonym/response id only: never the name or email.
  const sessionRef = { id: sessionId, response_id: responseId };
  await recordServerEvent(sessionRef, responseId, "consent_accepted", `${responseId}`, { props: { third_party: consent.thirdPartyAnalytics } });
  await recordServerEvent(sessionRef, responseId, resumed ? "questionnaire_resumed" : "questionnaire_started", resumed ? `${sessionId}` : `${responseId}`);

  return Response.json({ state: "in_progress", resumed, pseudonym: pseudonym(participantId) });
});
