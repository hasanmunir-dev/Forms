import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { serverEnv } from "@/lib/server/env";

let client: SupabaseClient | undefined;

/**
 * Service-role client. BYPASSES RLS. Server only; use exclusively in route handlers
 * that have already validated their input (participant writes). Never import from
 * a client component — `server-only` makes that a build error.
 */
export function supabaseAdmin(): SupabaseClient {
  if (!client) {
    const env = serverEnv();
    client = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return client;
}
