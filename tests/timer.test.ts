import { test } from "node:test";
import assert from "node:assert/strict";
import { QuestionTimer } from "../src/lib/tracking/question-timer";

function clock() {
  let t = 1_000_000;
  return { now: () => t, advance: (ms: number) => void (t += ms) };
}

test("counts active time while visible and recently active", () => {
  const c = clock();
  const timer = new QuestionTimer({ now: c.now });
  for (let i = 0; i < 10; i++) { c.advance(1000); timer.tick(); }
  const s = timer.endSegment();
  assert.equal(s.elapsed_ms, 10_000);
  assert.equal(s.active_ms, 10_000);
  assert.equal(s.hidden_ms, 0);
});

test("does not count hidden-tab time as active", () => {
  const c = clock();
  const timer = new QuestionTimer({ now: c.now });
  c.advance(3000); timer.setVisible(false);
  for (let i = 0; i < 20; i++) { c.advance(1000); timer.tick(); } // 20s hidden
  timer.setVisible(true);
  c.advance(2000);
  const s = timer.endSegment();
  assert.equal(s.active_ms, 5_000);          // 3s before + 2s after
  assert.equal(s.hidden_ms, 20_000);
  assert.ok(s.active_ms <= s.elapsed_ms);
});

test("stops active clock after idle timeout", () => {
  const c = clock();
  const timer = new QuestionTimer({ now: c.now, idleMs: 10_000 });
  for (let i = 0; i < 30; i++) { c.advance(1000); timer.tick(); }
  const s = timer.endSegment();
  assert.equal(s.active_ms, 10_000);
  assert.equal(s.elapsed_ms, 30_000);
});

test("a laptop sleep cannot credit hours of reading", () => {
  const c = clock();
  const timer = new QuestionTimer({ now: c.now, maxTickMs: 5000 });
  c.advance(60 * 60 * 1000); timer.activity(); timer.tick();
  assert.equal(timer.endSegment().active_ms, 5000);
});

test("first interaction / first answer are relative to first display and changes are counted", () => {
  const c = clock();
  const timer = new QuestionTimer({ now: c.now });
  c.advance(4000); timer.interaction();
  c.advance(2000); timer.answered(false);
  c.advance(1000); timer.answered(true);
  const s = timer.peek();
  assert.equal(s.first_interaction_ms, 4000);
  assert.equal(s.first_answer_ms, 6000);
  assert.equal(s.changes, 1);
  // first_* survive a segment split (tab hidden then returned)
  timer.endSegment();
  assert.equal(timer.peek().first_answer_ms, 6000);
  assert.equal(timer.peek().changes, 0);
});
