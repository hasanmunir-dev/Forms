import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { serverEnv } from "@/lib/server/env";

/**
 * Supabase client bound to the signed-in user's cookies. RLS applies, so an
 * admin-dashboard query can only return what the database allows that user.
 * Must be called in a request scope (inside <Suspense> under Cache Components).
 */
export async function supabaseServer() {
  const env = serverEnv();
  const cookieStore = await cookies();
  return createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        try {
          for (const { name, value, options } of toSet) cookieStore.set(name, value, options);
        } catch {
          // Called from a Server Component: cookie refresh is handled by proxy.ts.
        }
      },
    },
  });
}
