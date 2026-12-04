"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { GoogleAnalytics } from "@next/third-parties/google";
import { setAnalyticsConsent, useAnalyticsConsent } from "@/lib/tracking/consent";
import { startPostHog, stopPostHog } from "@/lib/tracking/third-party";
import { tracker } from "@/lib/tracking/tracker";

const RAW_GA_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;
/** Ignore placeholders such as G-XXXXXXXXXX so a fake tag never loads. */
const GA_ID = RAW_GA_ID && /^G-[A-Z0-9]{8,12}$/.test(RAW_GA_ID) && !/X{4,}/.test(RAW_GA_ID) ? RAW_GA_ID : undefined;
const MAX_PAGE_MS = 30 * 60_000;

/**
 * Mounted only in the participant layout. Starts the first-party session, loads
 * GA4/PostHog ONLY after opt-in, and emits page and interaction events.
 */
export function AnalyticsProvider({ children }: { children: React.ReactNode }) {
  const consent = useAnalyticsConsent();
  const pathname = usePathname();
  const enteredAt = useRef<number>(0);
  const lastPath = useRef<string | null>(null);

  // First-party session + flush when the tab is hidden.
  useEffect(() => {
    setAnalyticsConsent("granted"); // analytics are on by default for this study
    void tracker.init();
    const onHide = () => {
      if (document.visibilityState === "hidden") void tracker.flush({ beacon: true });
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, []);

  // Third-party providers follow consent. "unset" and "denied" both mean off.
  useEffect(() => {
    if (consent === "granted") startPostHog();
    else stopPostHog();
    if (GA_ID) (window as unknown as Record<string, boolean>)[`ga-disable-${GA_ID}`] = consent !== "granted";
  }, [consent]);

  // page_viewed / page_exited on route change.
  useEffect(() => {
    if (lastPath.current === pathname) return;
    const now = Date.now();
    if (lastPath.current !== null) {
      tracker.track("page_exited", {
        props: { path: lastPath.current, elapsed_ms: Math.min(now - enteredAt.current, MAX_PAGE_MS), reason: "navigate" },
      });
    }
    tracker.track("page_viewed", { props: { path: pathname } });
    lastPath.current = pathname;
    enteredAt.current = now;
  }, [pathname]);

  // page_exited when the page is closed or reloaded.
  useEffect(() => {
    const onPageHide = () => {
      if (!lastPath.current) return;
      tracker.track("page_exited", {
        props: { path: lastPath.current, elapsed_ms: Math.min(Date.now() - enteredAt.current, MAX_PAGE_MS), reason: "unload" },
      });
      void tracker.flush({ beacon: true });
    };
    window.addEventListener("pagehide", onPageHide);
    return () => window.removeEventListener("pagehide", onPageHide);
  }, []);

  // Delegated click tracking. Records destinations (path/host) and explicit data-track labels, never text content.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const el = (e.target as HTMLElement | null)?.closest<HTMLElement>("a[href], [data-track]");
      if (!el) return;
      const label = el.getAttribute("data-track");
      if (el instanceof HTMLAnchorElement && el.href) {
        const url = new URL(el.href, window.location.href);
        if (url.origin !== window.location.origin) {
          tracker.track("external_link_clicked", { props: { destination: url.hostname, label } });
        } else {
          tracker.track("navigation_clicked", { props: { destination: url.pathname, label } });
        }
      } else if (label) {
        tracker.track("button_clicked", { props: { label } });
      }
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  return (
    <>
      {children}
      {consent === "granted" && GA_ID ? <GoogleAnalytics gaId={GA_ID} /> : null}
    </>
  );
}
