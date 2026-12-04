import "server-only";
import { createHash } from "node:crypto";
import { ApiError } from "./errors";

/**
 * Fixed-window in-memory rate limiter keyed by hashed client IP + bucket.
 * The IP is hashed and never stored in the database or logged.
 *
 * LIMITATION: state is per server instance. On serverless/multi-instance hosting
 * it limits per instance only. For hard guarantees, put Vercel/Cloudflare WAF
 * rate limiting in front or swap this for Upstash/Redis (same function signature).
 */
const windows = new Map<string, { count: number; resetAt: number }>();

function clientKey(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = fwd || req.headers.get("x-real-ip") || "unknown";
  return createHash("sha256").update(ip).digest("hex").slice(0, 24);
}

export function rateLimit(req: Request, bucket: string, limit: number, windowMs: number): void {
  const now = Date.now();
  const key = `${bucket}:${clientKey(req)}`;
  const w = windows.get(key);
  if (!w || w.resetAt <= now) {
    windows.set(key, { count: 1, resetAt: now + windowMs });
  } else if (++w.count > limit) {
    throw new ApiError(429, "Too many requests. Please slow down.", "rate_limited");
  }
  if (windows.size > 5000) for (const [k, v] of windows) if (v.resetAt <= now) windows.delete(k);
}
