/**
 * Measures how long a question is actually *read/worked on*, separately from how
 * long it was merely open.
 *
 *  - elapsed_ms : wall-clock time the question was on screen in this segment
 *  - active_ms  : time the tab was visible AND the participant showed recent activity
 *  - hidden_ms  : time the tab was hidden (tab switch, minimised, screen locked)
 *
 * Time is accumulated by `tick()` in small deltas, never as (end - start), so a
 * laptop sleeping or a throttled timer cannot credit hours of "reading".
 * The clock is injectable, which keeps this class unit-testable.
 */
export type SegmentSnapshot = {
  elapsed_ms: number;
  active_ms: number;
  hidden_ms: number;
  /** ms from the question FIRST appearing to the first interaction (null if none yet). */
  first_interaction_ms: number | null;
  /** ms from the question FIRST appearing to the first answer (null if none yet). */
  first_answer_ms: number | null;
  changes: number;
};

export type TimerOptions = {
  now?: () => number;
  /** No activity for this long while visible stops the active clock. */
  idleMs?: number;
  /** Largest single delta credited by one tick (guards against sleep / timer throttling). */
  maxTickMs?: number;
};

export class QuestionTimer {
  private now: () => number;
  private idleMs: number;
  private maxTickMs: number;

  private firstShownAt: number;
  private segmentStart: number;
  private lastTick: number;
  private lastActivity: number;
  private visible = true;

  private active = 0;
  private hidden = 0;
  private changes = 0;
  private firstInteractionAt: number | null = null;
  private firstAnswerAt: number | null = null;

  constructor(opts: TimerOptions = {}) {
    this.now = opts.now ?? Date.now;
    this.idleMs = opts.idleMs ?? 90_000;
    this.maxTickMs = opts.maxTickMs ?? 5_000;
    const t = this.now();
    this.firstShownAt = this.segmentStart = this.lastTick = this.lastActivity = t;
  }

  /** Call every ~1s while mounted. */
  tick(): void {
    const t = this.now();
    const delta = Math.min(Math.max(t - this.lastTick, 0), this.maxTickMs);
    this.lastTick = t;
    if (!this.visible) this.hidden += delta;
    else if (t - this.lastActivity <= this.idleMs) this.active += delta;
  }

  setVisible(v: boolean): void {
    this.tick();
    this.visible = v;
    if (v) this.lastActivity = this.now(); // returning to the tab counts as activity
  }

  /** Pointer, key, touch or scroll activity. */
  activity(): void {
    this.lastActivity = this.now();
  }

  /** The participant touched the question's own controls. */
  interaction(): void {
    this.activity();
    if (this.firstInteractionAt === null) this.firstInteractionAt = this.now();
  }

  /** @param isChange true when this replaces a previous non-empty answer */
  answered(isChange: boolean): void {
    this.interaction();
    if (this.firstAnswerAt === null) this.firstAnswerAt = this.now();
    if (isChange) this.changes += 1;
  }

  /** Snapshot of the current segment without resetting it. */
  peek(): SegmentSnapshot {
    this.tick();
    const t = this.now();
    return {
      elapsed_ms: t - this.segmentStart,
      active_ms: Math.min(this.active, t - this.segmentStart),
      hidden_ms: this.hidden,
      first_interaction_ms: this.firstInteractionAt === null ? null : this.firstInteractionAt - this.firstShownAt,
      first_answer_ms: this.firstAnswerAt === null ? null : this.firstAnswerAt - this.firstShownAt,
      changes: this.changes,
    };
  }

  /** Ends the current segment (tab hidden, navigation, unload) and starts a fresh one. */
  endSegment(): SegmentSnapshot {
    const snap = this.peek();
    const t = this.now();
    this.segmentStart = this.lastTick = t;
    this.active = 0;
    this.hidden = 0;
    this.changes = 0;
    return snap;
  }
}
