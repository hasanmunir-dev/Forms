import { z } from "zod";
import { ApiError, readJson, withErrorHandling } from "@/lib/server/errors";
import { rateLimit } from "@/lib/server/rate-limit";
import { classifySource, parseUserAgent } from "@/lib/server/ua";
import { supabaseAdmin } from "@/lib/supabase/admin";

const bodySchema = z.object({
  sessionId: z.uuid().optional(),
  referrerHost: z.string().max(120).nullish(),
  utmSource: z.string().max(60).nullish(),
  utmMedium: z.string().max(60).nullish(),
  utmCampaign: z.string().max(80).nullish(),
  viewportWidth: z.number().int().min(100).max(10000).nullish(),
  language: z.string().max(20).nullish(),
});

/**
 * Creates (or re-validates) an anonymous questionnaire session. No identifier is
 * persisted in a cookie here: the ID lives in sessionStorage so a refresh keeps the
 * same session, and closing the tab ends it.
 */
export const POST = withErrorHandling(async (req) => {
  rateLimit(req, "session", 30, 60_000);
  const body = await readJson(req, bodySchema);
  const db = supabaseAdmin();

  if (body.sessionId) {
    const existing = await db.from("questionnaire_sessions").select("id").eq("id", body.sessionId).maybeSingle();
    if (existing.error) throw existing.error;
    if (existing.data) return Response.json({ sessionId: existing.data.id });
  }

  const ua = parseUserAgent(req.headers.get("user-agent"));
  const created = await db
    .from("questionnaire_sessions")
    .insert({
      device_category: ua.device_category,
      browser: ua.browser,
      os: ua.os,
      referrer_host: body.referrerHost ?? null,
      referrer_source: classifySource(body.referrerHost ?? null, body.utmSource ?? null),
      utm_source: body.utmSource ?? null,
      utm_medium: body.utmMedium ?? null,
      utm_campaign: body.utmCampaign ?? null,
      viewport_width: body.viewportWidth ?? null,
      language: body.language ?? null,
    })
    .select("id")
    .single();
  if (created.error) throw new ApiError(500, "Could not start a session.", "session_failed");
  return Response.json({ sessionId: created.data.id });
});
