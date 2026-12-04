import { test } from "node:test";
import assert from "node:assert/strict";
import { questionnaire } from "../src/config/questionnaire";
import { assertValidConfig, pruneHiddenAnswers, validateAnswers, visibleQuestions, answerSchemaFor } from "../src/lib/questionnaire/logic";
import { computeKpis, effectiveStatus, funnel, median, questionStats, questionTimings, stdev, type EventRow, type ResponseRow } from "../src/lib/analytics/compute";

const NOW = Date.parse("2026-12-04T12:00:00Z");
const resp = (id: string, over: Partial<ResponseRow> = {}): ResponseRow => ({
  id, participant_id: `p-${id}`, status: "in_progress", started_at: "2026-12-04T10:00:00Z", completed_at: null,
  last_activity_at: "2026-12-04T10:05:00Z", elapsed_ms: null, active_ms: null, device_category: "mobile", browser: "Chrome", os: "Android", referrer_source: "WhatsApp", ...over,
});
const ev = (name: string, response_id: string, extra: Partial<EventRow> = {}): EventRow => ({
  name, response_id, session_id: `s-${response_id}`, question_key: null, section_key: null, props: {}, received_at: "2026-12-04T10:01:00Z", path: null, ...extra,
});

test("config is valid: 25-30 questions, 17 original + new", () => {
  assertValidConfig(questionnaire);
  assert.ok(questionnaire.questions.length >= 25 && questionnaire.questions.length <= 30);
  assert.equal(questionnaire.questions.filter((q) => q.origin === "original").length, 17);
});

test("non-AI users skip usage-dependent questions; hidden answers are pruned", () => {
  const vis = visibleQuestions(questionnaire, { ai_tools: ["none"] }).map((q) => q.id);
  assert.ok(!vis.includes("q_clarity") && vis.includes("esl_reliance") && vis.includes("open_rules"));
  assert.deepEqual(pruneHiddenAnswers(questionnaire, { ai_tools: ["none"], doc_freq: "often" }), { ai_tools: ["none"] });
});

test("server validation rejects tampered values", () => {
  const q = questionnaire.questions.find((x) => x.id === "role")!;
  assert.equal(answerSchemaFor(q).safeParse("hacker").success, false);
  const multi = questionnaire.questions.find((x) => x.id === "ai_tools")!;
  assert.equal(answerSchemaFor(multi).safeParse(["none", "chatgpt"]).success, false); // exclusive option
  const likert = questionnaire.questions.find((x) => x.id === "q_clarity")!;
  assert.equal(answerSchemaFor(likert).safeParse(6).success, false);
  assert.ok(validateAnswers(questionnaire, {}).length > 0);
});

test("stats helpers", () => {
  assert.equal(median([1, 3, 2]), 2);
  assert.equal(median([1, 2, 3, 4]), 2.5);
  assert.ok(Math.abs(stdev([2, 4, 4, 4, 5, 5, 7, 9])! - 2.138) < 0.01); // sample SD
});

test("abandonment is derived from idle time", () => {
  const r = resp("a");
  assert.equal(effectiveStatus(r, NOW, 30 * 60_000), "abandoned");
  assert.equal(effectiveStatus(resp("b", { last_activity_at: "2026-12-04T11:50:00Z" }), NOW, 30 * 60_000), "in_progress");
  assert.equal(effectiveStatus(resp("c", { status: "completed" }), NOW, 30 * 60_000), "completed");
});

test("question timings sum segments and ignore resumed views in view count", () => {
  const events = [
    ev("question_viewed", "a", { question_key: "role", props: { reason: "initial" } }),
    ev("question_exited", "a", { question_key: "role", props: { active_ms: 4000, elapsed_ms: 5000 } }),
    ev("question_viewed", "a", { question_key: "role", props: { reason: "resumed" } }),
    ev("question_exited", "a", { question_key: "role", props: { active_ms: 3000, elapsed_ms: 3500 } }),
  ];
  const t = questionTimings(events).get("role")!.get("a")!;
  assert.deepEqual(t, { active_ms: 7000, elapsed_ms: 8500, views: 1 });
});

test("KPIs and per-question stats come from the rows", () => {
  const responses = [
    resp("a", { status: "completed", completed_at: "2026-12-04T10:08:00Z", elapsed_ms: 480_000, active_ms: 400_000 }),
    resp("b"), // abandoned (idle)
    resp("c", { last_activity_at: "2026-12-04T11:55:00Z" }), // still in progress
  ];
  const timings = questionTimings([ev("question_exited", "a", { question_key: "role", props: { active_ms: 6000 } })]);
  const k = computeKpis(responses, [], timings, NOW, 30 * 60_000);
  assert.equal(k.starts, 3); assert.equal(k.completed, 1); assert.equal(k.incomplete, 2); assert.equal(k.abandoned, 1);
  assert.ok(Math.abs(k.completionRate - 33.33) < 0.1);
  assert.equal(k.avgCompletionMs, 480_000);
  assert.equal(k.avgQuestionMs, 6000);

  const stats = questionStats(questionnaire,
    [{ response_id: "a", key: "q_clarity", value: 4, skipped: false, change_count: 2 }, { response_id: "x", key: "q_clarity", value: 1, skipped: false, change_count: 0 }],
    timings, new Set(["a"]));
  const clarity = stats.find((s) => s.question.id === "q_clarity")!;
  assert.equal(clarity.answered, 1); // response "x" is not completed -> excluded
  assert.equal(clarity.numeric?.mean, 4);
  assert.equal(clarity.modifications, 2);
});

test("funnel is monotonic and derived from events", () => {
  const responses = [resp("a", { status: "completed" }), resp("b"), resp("c")];
  const events = [
    ev("page_viewed", "a", { path: "/", session_id: "s1" }), ev("page_viewed", "b", { path: "/", session_id: "s2" }), ev("page_viewed", "c", { path: "/", session_id: "s3" }), ev("page_viewed", "z", { path: "/", session_id: "s4" }),
    ev("consent_accepted", "a"), ev("consent_accepted", "b"), ev("consent_accepted", "c"),
    ev("question_viewed", "a", { question_key: "role", section_key: "background" }), ev("question_viewed", "b", { question_key: "role", section_key: "background" }),
    ev("question_viewed", "b", { question_key: "doc_freq", section_key: "usage" }),
  ];
  const f = funnel(questionnaire, [], responses, events);
  for (let i = 1; i < f.length; i++) assert.ok(f[i].entered <= f[i - 1].entered, `${f[i].label} not monotonic`);
  assert.equal(f[0].entered, 4);
  assert.equal(f.find((s) => s.id === "consent")!.entered, 3);
  assert.equal(f.at(-1)!.entered, 1);
});
