"use client";
import posthog from "posthog-js";
import { THIRD_PARTY_PROP_ALLOWLIST } from "./events";
import { getAnalyticsConsent } from "./consent";

type Props = Record<string, string | number | boolean | null>;

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
  }
}

let posthogReady = false;

/** Drops every property that is not explicitly allow-listed. Answers can never pass this filter. */
export function sanitizeProps(props: Props | undefined): Props {
  const out: Props = {};
  for (const [k, v] of Object.entries(props ?? {})) {
    if (THIRD_PARTY_PROP_ALLOWLIST.has(k)) out[k] = typeof v === "string" ? v.slice(0, 60) : v;
  }
  return out;
}

export function startPostHog(): void {
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  if (!key || posthogReady) {
    if (posthogReady) posthog.opt_in_capturing();
    return;
  }
  posthog.init(key, {
    api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://eu.i.posthog.com",
    // Privacy configuration: questionnaire pages hold sensitive free-text answers.
    disable_session_recording: true, // no replay: it could capture typed answers
    autocapture: false, // no automatic element/text capture; we send explicit events only
    capture_pageview: false, // page views are sent explicitly by our tracker
    capture_pageleave: false,
    person_profiles: "identified_only",
    persistence: "localStorage",
    respect_dnt: true,
    mask_all_text: true,
    mask_all_element_attributes: true,
    opt_out_capturing_by_default: false,
  });
  posthogReady = true;
}

export function stopPostHog(): void {
  if (posthogReady) {
    posthog.opt_out_capturing();
    posthog.reset();
  }
}

export function identifyPseudonym(id: string): void {
  if (posthogReady && getAnalyticsConsent() === "granted") posthog.identify(id);
}

/** Fans an event out to GA4 and PostHog, only with consent and only with sanitised props. */
export function forwardEvent(name: string, props?: Props): void {
  if (getAnalyticsConsent() !== "granted") return;
  const clean = sanitizeProps(props);
  window.gtag?.("event", name, clean);
  if (posthogReady) posthog.capture(name, clean);
}
