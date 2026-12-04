import "server-only";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { serverEnv } from "./env";

export const PARTICIPANT_COOKIE = "rp_participant";
const ONE_YEAR = 60 * 60 * 24 * 365;

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
export const newToken = () => randomBytes(32).toString("base64url");

/** Stable pseudonym derived from an internal ID; safe to display or send to PostHog. */
export function pseudonym(id: string): string {
  return createHmac("sha256", serverEnv().PSEUDONYM_SECRET).update(id).digest("hex").slice(0, 12);
}

export async function readParticipantToken(): Promise<string | undefined> {
  return (await cookies()).get(PARTICIPANT_COOKIE)?.value;
}

export async function setParticipantToken(token: string): Promise<void> {
  (await cookies()).set(PARTICIPANT_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: ONE_YEAR,
  });
}
