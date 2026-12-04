import assert from "node:assert/strict";
import test from "node:test";
import { emailKey } from "../src/lib/email";
import { sanitiseDraft } from "../src/lib/questionnaire/draft";
import { questionnaire } from "../src/lib/questionnaire";

test("emailKey: casing, whitespace, +tags and gmail dots map to one key", () => {
  const k = emailKey("janedoe@gmail.com");
  for (const v of [" Jane.Doe@Gmail.com ", "jane.doe+study@gmail.com", "JANEDOE+x@googlemail.com"]) assert.equal(emailKey(v), k);
});

test("emailKey: dots matter on non-gmail domains, different people stay different", () => {
  assert.notEqual(emailKey("a.b@example.com"), emailKey("ab@example.com"));
  assert.notEqual(emailKey("alice@example.com"), emailKey("bob@example.com"));
  assert.equal(emailKey("Alice+news@Example.com"), "alice@example.com");
});

test("sanitiseDraft: keeps valid answers, drops unknown questions, invalid options and bad shapes", () => {
  const draft = sanitiseDraft(questionnaire, {
    v: 1,
    updatedAt: "2026-12-04T00:00:00.000Z",
    answers: { role: "student", experience: "not_an_option", ghost_question: "x", ai_tools: ["chatgpt", "claude"] },
    changes: { role: 2, ghost_question: 5, experience: 3 },
  });
  assert.ok(draft);
  assert.deepEqual(Object.keys(draft.answers).sort(), ["ai_tools", "role"]);
  assert.deepEqual(draft.changes, { role: 2 });
  assert.equal(sanitiseDraft(questionnaire, null), null);
  assert.equal(sanitiseDraft(questionnaire, { v: 2, answers: {} }), null);
});

import { crosstab, durationHistogram, groupedMean, type AnswerRow, type ResponseRow } from "../src/lib/analytics/compute";
import { selectResponseIds } from "../src/lib/analytics/filter";
import { activeFilterCount, filtersToParams, parseFilters } from "../src/lib/admin/filters";

const R = (id: string, over: Partial<ResponseRow> = {}): ResponseRow => ({
  id, participant_id: "p" + id, status: "completed", started_at: "2026-12-01T10:00:00Z", completed_at: "2026-12-01T10:06:00Z", last_activity_at: "2026-12-01T10:06:00Z",
  elapsed_ms: 360_000, active_ms: 300_000, device_category: "desktop", browser: "Chrome", os: "Windows", referrer_source: "direct", ...over,
});
const A = (response_id: string, key: string, value: AnswerRow["value"]): AnswerRow => ({ response_id, key, value, skipped: false, change_count: 0 });

test("filters round-trip through the URL and ignore junk", () => {
  const f = parseFilters({ status: "completed", q: " Ann ", a_role: "student,data_analyst", a_bogus: "x", min: "3", from: "2026-12-01", device: "mobile" });
  assert.deepEqual(f.answers, { role: ["student", "data_analyst"] });
  assert.equal(f.q, "Ann");
  assert.equal(activeFilterCount(f), 6);
  assert.deepEqual(parseFilters(Object.fromEntries(filtersToParams(f))), f);
  assert.equal(activeFilterCount(parseFilters({ status: "weird", min: "-4", from: "nope" })), 0);
});

test("selectResponseIds: name/email search, answers (AND across, OR within), status and duration", () => {
  const rs = [R("1"), R("2", { device_category: "mobile", elapsed_ms: 900_000 }), R("3", { status: "in_progress", completed_at: null, elapsed_ms: null })];
  const ans = [A("1", "role", "student"), A("2", "role", "data_analyst"), A("1", "ai_tools", ["chatgpt", "claude"]), A("2", "ai_tools", ["claude"])];
  const contacts = new Map([["p1", { name: "Ann Lee", email: "ann@x.io" }], ["p2", { name: "Bob", email: "bob@y.io" }]]);
  const now = Date.parse("2026-12-02T00:00:00Z");
  const run = (sp: Record<string, string>) => [...selectResponseIds(rs, ans, contacts, parseFilters(sp), now, 30 * 60_000)].sort();
  assert.deepEqual(run({}), ["1", "2", "3"]);
  assert.deepEqual(run({ q: "ANN" }), ["1"]);
  assert.deepEqual(run({ q: "y.io" }), ["2"]);
  assert.deepEqual(run({ a_role: "student,data_analyst" }), ["1", "2"]);
  assert.deepEqual(run({ a_role: "student,data_analyst", a_ai_tools: "chatgpt" }), ["1"]);
  assert.deepEqual(run({ device: "mobile" }), ["2"]);
  assert.deepEqual(run({ min: "10" }), ["2"]);
  assert.deepEqual(run({ status: "abandoned" }), ["3"]);
});

test("crosstab, groupedMean and durationHistogram", () => {
  const rs = [R("1"), R("2"), R("3")];
  const done = new Set(rs.map((r) => r.id));
  const ans = [
    A("1", "role", "student"), A("2", "role", "student"), A("3", "role", "data_analyst"),
    A("1", "q_overall", 5), A("2", "q_overall", 3), A("3", "q_overall", 4),
    A("1", "ai_tools", ["chatgpt", "claude"]), A("2", "ai_tools", ["claude"]),
  ];
  const ct = crosstab(questionnaireForTest(), ans, done, "role", "ai_tools");
  assert.ok(ct);
  assert.equal(ct.n, 2);
  assert.equal(ct.rows.length, 1);
  const gm = groupedMean(questionnaireForTest(), ans, done, "q_overall", "role");
  assert.deepEqual(gm?.map((g) => [g.name, g.value, g.n]), [["Data analyst", 4, 1], ["Student", 4, 2]]);
  assert.equal(durationHistogram(rs).find((b) => b.name === "6–8")?.value, 3);
});

function questionnaireForTest() {
  return questionnaire;
}
