import "server-only";
import { z } from "zod";

const schema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(10),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(10),
  PSEUDONYM_SECRET: z.string().min(16),
});

export type ServerEnv = z.infer<typeof schema>;

let cached: ServerEnv | undefined;

/** Validated server environment. Throws a readable error naming the missing variables. */
export function serverEnv(): ServerEnv {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const missing = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new ConfigError(`Missing or invalid environment variables: ${missing}. See .env.example.`);
  }
  cached = parsed.data;
  return cached;
}

export class ConfigError extends Error {}

/** True when Supabase is configured. Lets pages render a setup notice instead of crashing. */
export function isSupabaseConfigured(): boolean {
  return schema.safeParse(process.env).success;
}
