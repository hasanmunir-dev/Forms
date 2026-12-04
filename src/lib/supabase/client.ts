"use client";
import { createBrowserClient } from "@supabase/ssr";

/** Browser client using the public anon key. Used only for admin sign-in/out; RLS protects all data. */
export function supabaseBrowser() {
  return createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
}
