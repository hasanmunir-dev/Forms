"use client";
import { useSyncExternalStore } from "react";

/**
 * Consent for THIRD-PARTY analytics (GA4 + PostHog) only. Study consent is
 * separate and stored server-side with the response. Default is "unset", which
 * is treated as NOT granted: nothing third-party loads until the participant opts in.
 */
export type AnalyticsConsent = "granted" | "denied" | "unset";
const KEY = "rp_analytics_consent";
const EVENT = "rp:consent-changed";

export function getAnalyticsConsent(): AnalyticsConsent {
  if (typeof window === "undefined") return "unset";
  try {
    const v = window.localStorage.getItem(KEY);
    return v === "granted" || v === "denied" ? v : "unset";
  } catch {
    return "unset";
  }
}

export function setAnalyticsConsent(value: Exclude<AnalyticsConsent, "unset">): void {
  try {
    window.localStorage.setItem(KEY, value);
  } catch {
    /* storage blocked: consent stays unset, nothing loads */
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

export function useAnalyticsConsent(): AnalyticsConsent {
  return useSyncExternalStore(subscribe, getAnalyticsConsent, () => "unset");
}
