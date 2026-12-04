import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";

export type AdminUser = { id: string; email: string; role: "admin" };

/**
 * Data-access-layer check. Verifies the session with Supabase (getUser validates
 * the JWT, unlike getSession) AND that the profile role is 'admin'. Call from
 * every admin page/route; do not rely on proxy.ts alone.
 */
export const getAdmin = cache(async (): Promise<AdminUser | null> => {
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", data.user.id).maybeSingle();
  if (profile?.role !== "admin") return null;
  return { id: data.user.id, email: data.user.email ?? "", role: "admin" };
});

export async function requireAdmin(): Promise<AdminUser> {
  const admin = await getAdmin();
  if (!admin) redirect("/admin/login?error=forbidden");
  return admin;
}
