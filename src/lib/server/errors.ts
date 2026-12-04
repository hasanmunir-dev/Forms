import "server-only";
import { connection } from "next/server";
import { ZodError } from "zod";
import { ConfigError } from "./env";

/** Errors whose message is safe to show to API clients. */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code: string = "error",
  ) {
    super(message);
  }
}

type Handler = (req: Request) => Promise<Response>;

/**
 * Centralised error handling for route handlers. Unknown errors are logged by
 * NAME ONLY - never the message or body - because bodies hold questionnaire answers.
 */
export function withErrorHandling(handler: Handler): Handler {
  return async (req) => {
    // Handlers read cookies and the database: always request-time, never prerendered.
    await connection();
    try {
      return await handler(req);
    } catch (e) {
      // Next.js uses thrown errors with a `digest` for control flow (redirects, dynamic bail-outs). Never swallow them.
      if (e instanceof Error && typeof (e as Error & { digest?: unknown }).digest === "string") throw e;
      if (e instanceof ApiError) {
        return Response.json({ error: { code: e.code, message: e.message } }, { status: e.status });
      }
      if (e instanceof ZodError) {
        return Response.json({ error: { code: "invalid_request", message: "The request was not valid." } }, { status: 400 });
      }
      if (e instanceof ConfigError) {
        console.error("[api] configuration error");
        return Response.json({ error: { code: "not_configured", message: "The server is not configured yet." } }, { status: 503 });
      }
      console.error("[api] unexpected error:", e instanceof Error ? e.name : "unknown");
      return Response.json({ error: { code: "server_error", message: "Something went wrong. Please try again." } }, { status: 500 });
    }
  };
}

/** Parses a JSON body with a Zod schema, enforcing a size cap. */
export async function readJson<T>(req: Request, schema: { parse: (v: unknown) => T }, maxBytes = 64_000): Promise<T> {
  const text = await req.text();
  if (text.length > maxBytes) throw new ApiError(413, "Request too large.", "too_large");
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ApiError(400, "Invalid JSON.", "invalid_json");
  }
  return schema.parse(raw);
}
