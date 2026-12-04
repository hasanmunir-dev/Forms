"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin/auth";
import { supabaseServer } from "@/lib/supabase/server";

const schema = z.object({
  retention_days: z.number().int().min(30, "Retention must be at least 30 days.").max(3650),
  abandon_after_minutes: z.number().int().min(5).max(1440),
  collection_open: z.boolean(),
});

export type ActionResult = { ok: true; message: string } | { ok: false; message: string };

export async function updateSettings(input: z.infer<typeof schema>): Promise<ActionResult> {
  await requireAdmin(); // never trust the client: re-check on every action
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Invalid settings." };

  const sb = await supabaseServer();
  const now = new Date().toISOString();
  const rows = Object.entries(parsed.data).map(([key, value]) => ({ key, value, updated_at: now }));
  const { error } = await sb.from("app_settings").upsert(rows, { onConflict: "key" });
  if (error) return { ok: false, message: "Could not save settings." };
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Settings saved." };
}

export async function purgeExpiredData(): Promise<ActionResult> {
  await requireAdmin();
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("purge_expired_data");
  if (error) return { ok: false, message: "Could not run the retention purge." };
  revalidatePath("/admin", "layout");
  return { ok: true, message: `Deleted ${data ?? 0} expired response(s).` };
}
