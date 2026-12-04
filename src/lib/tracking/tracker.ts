"use client";
import { SERVER_RECORDED_EVENTS, type EventInput, type EventName } from "./events";
import { forwardEvent } from "./third-party";

type Props = Record<string, string | number | boolean | null>;
type TrackOptions = { questionKey?: string; sectionKey?: string; props?: Props };

const SESSION_KEY = "rp_session_id";
const FLUSH_MS = 4000;
const MAX_QUEUE = 200;

/**
 * Client event tracker.
 *  - First-party: batches events to /api/events (idempotent via client event_id).
 *  - Third-party: forwards a sanitised copy to GA4/PostHog only if the participant opted in.
 *  - Survives refresh (sessionId in sessionStorage) and page exit (sendBeacon on pagehide).
 */
class Tracker {
  private sessionId: string | null = null;
  private initPromise: Promise<string | null> | null = null;
  private queue: EventInput[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private sending = false;

  init(): Promise<string | null> {
    if (typeof window === "undefined") return Promise.resolve(null);
    this.initPromise ??= this.createSession();
    return this.initPromise;
  }

  getSessionId(): string | null {
    return this.sessionId;
  }

  private async createSession(): Promise<string | null> {
    try {
      const params = new URLSearchParams(window.location.search);
      let referrerHost: string | null = null;
      try {
        referrerHost = document.referrer ? new URL(document.referrer).hostname : null;
        if (referrerHost === window.location.hostname) referrerHost = null;
      } catch {
        referrerHost = null;
      }
      const stored = window.sessionStorage.getItem(SESSION_KEY) ?? undefined;
      const res = await fetch("/api/session", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          sessionId: stored,
          referrerHost,
          utmSource: params.get("utm_source"),
          utmMedium: params.get("utm_medium"),
          utmCampaign: params.get("utm_campaign"),
          viewportWidth: window.innerWidth,
          language: navigator.language,
        }),
      });
      if (!res.ok) return null;
      const { sessionId } = (await res.json()) as { sessionId: string };
      this.sessionId = sessionId;
      window.sessionStorage.setItem(SESSION_KEY, sessionId);
      void this.flush();
      return sessionId;
    } catch {
      this.initPromise = null; // allow a later retry
      return null;
    }
  }

  track(name: EventName, opts: TrackOptions = {}): void {
    if (typeof window === "undefined") return;
    const props = { ...opts.props };
    if (opts.questionKey) props.question_id = opts.questionKey;
    if (opts.sectionKey) props.section_id = opts.sectionKey;
    forwardEvent(name, props);

    if (SERVER_RECORDED_EVENTS.has(name)) return; // server records these authoritatively
    this.queue.push({
      event_id: crypto.randomUUID(),
      name,
      occurred_at: Date.now(),
      path: window.location.pathname,
      question_key: opts.questionKey,
      section_key: opts.sectionKey,
      props: opts.props,
    });
    if (this.queue.length > MAX_QUEUE) this.queue.splice(0, this.queue.length - MAX_QUEUE);
    this.schedule();
  }

  private schedule() {
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.flush();
    }, FLUSH_MS);
    if (this.queue.length >= 20) {
      clearTimeout(this.timer);
      this.timer = null;
      void this.flush();
    }
  }

  async flush(opts: { beacon?: boolean } = {}): Promise<void> {
    if (!this.sessionId || !this.queue.length || (this.sending && !opts.beacon)) return;
    const batch = this.queue.splice(0, 50);
    const body = JSON.stringify({ sessionId: this.sessionId, events: batch });

    if (opts.beacon && navigator.sendBeacon) {
      const ok = navigator.sendBeacon("/api/events", new Blob([body], { type: "application/json" }));
      if (!ok) this.queue.unshift(...batch);
      return;
    }
    this.sending = true;
    try {
      const res = await fetch("/api/events", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body,
        keepalive: true,
      });
      if (res.status === 404) {
        // Session vanished server-side: start a fresh one and retry once.
        window.sessionStorage.removeItem(SESSION_KEY);
        this.sessionId = null;
        this.initPromise = null;
        this.queue.unshift(...batch);
        await this.init();
      } else if (!res.ok && res.status >= 500) {
        this.queue.unshift(...batch); // transient: retry later
      }
    } catch {
      this.queue.unshift(...batch);
    } finally {
      this.sending = false;
      if (this.queue.length) this.schedule();
    }
  }
}

export const tracker = new Tracker();
