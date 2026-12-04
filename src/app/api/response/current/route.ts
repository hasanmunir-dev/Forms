import { withErrorHandling } from "@/lib/server/errors";
import { pseudonym } from "@/lib/server/participant";
import { rateLimit } from "@/lib/server/rate-limit";
import { getCurrentResponse } from "@/lib/server/response-service";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * Who is answering (from the httpOnly cookie) and whether they already submitted.
 * Answers are not returned: the draft is kept in the participant's browser.
 */
export const GET = withErrorHandling(async (req) => {
  rateLimit(req, "current", 60, 60_000);
  const cur = await getCurrentResponse();
  if (!cur) return Response.json({ state: "none" });
  if (cur.status === "completed") return Response.json({ state: "completed", pseudonym: pseudonym(cur.participantId) });

  const sessionId = new URL(req.url).searchParams.get("sessionId");
  if (sessionId && /^[0-9a-f-]{36}$/.test(sessionId)) {
    // Link this (possibly new) tab session to the response so its events correlate.
    await supabaseAdmin()
      .from("questionnaire_sessions")
      .update({ participant_id: cur.participantId, response_id: cur.responseId })
      .eq("id", sessionId);
  }
  return Response.json({ state: "in_progress", email: cur.email, name: cur.name, pseudonym: pseudonym(cur.participantId) });
});
