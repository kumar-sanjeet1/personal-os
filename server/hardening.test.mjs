import test from "node:test";
import assert from "node:assert/strict";

import {
  buildConversationDigest,
  canAgentUseCapability,
  computeGoalRollup,
  mergeConversationTurns,
  normalizeVoiceTranscript,
  rankContextTasks,
  requestCredentialKind,
  resolveConversationScope,
  resolveUniqueEntity,
} from "./hardening.mjs";

const terms = [
  { canonicalText: "Arya", aliases: ["area", "aarya"], termType: "person", entityId: "arya" },
  { canonicalText: "TripzOS", aliases: ["trips os"], termType: "brand" },
  { canonicalText: "Claude Engineer", aliases: ["cloud engineer"], termType: "agent" },
];

test("voice corrects workspace people in assignment context", () => {
  const result = normalizeVoiceTranscript("assign this to area", terms);
  assert.equal(result.normalizedTranscript, "assign this to Arya");
  assert.equal(result.corrections[0].entityId, "arya");
});

test("voice does not rewrite ordinary uses of area", () => {
  assert.equal(normalizeVoiceTranscript("this area is blocked", terms).normalizedTranscript, "this area is blocked");
});

test("voice normalizes brands and agent names", () => {
  assert.equal(normalizeVoiceTranscript("ask cloud engineer to fix trips os", terms).normalizedTranscript, "ask Claude Engineer to fix TripzOS");
});

test("goal rollup counts contributing completed tasks and excludes skipped/support work", () => {
  const rollup = computeGoalRollup([
    { status: "done", contributesToGoal: true },
    { status: "done", contributesToGoal: true },
    { status: "blocked", contributesToGoal: true },
    { status: "skipped", contributesToGoal: true },
    { status: "done", contributesToGoal: false },
  ], 4);
  assert.deepEqual(rollup, { included: 3, completed: 2, blocked: 1, skipped: 1, excluded: 1, progress: 50, health: "blocked" });
});

test("targetless goal becomes ready only when every included task is done", () => {
  assert.equal(computeGoalRollup([{ status: "done" }, { status: "done" }]).health, "ready");
  assert.equal(computeGoalRollup([{ status: "done" }, { status: "review" }]).health, "in_progress");
});

test("Claude Engineer receives only the intended task capabilities", () => {
  const actor = { name: "claude-engineer", role: "agent" };
  assert.equal(canAgentUseCapability(actor, "task:create"), true);
  assert.equal(canAgentUseCapability({ agent_key: "engineering-agent", role: "agent" }, "task:manage_assigned"), true);
  assert.equal(canAgentUseCapability(actor, "task:finalize_assigned"), true);
  assert.equal(canAgentUseCapability(actor, "workspace:approve"), false);
  assert.equal(canAgentUseCapability({ name: "content-agent", role: "agent" }, "task:create"), false);
});

test("context ranking isolates and prioritizes the focused entity", () => {
  const tasks = [
    { id: "recent", title: "Unrelated recent task", status: "todo", updatedAt: "2026-07-31T10:00:00Z" },
    { id: "goal-task", title: "Publish the indexing report", goalId: "goal-1", status: "todo", updatedAt: "2026-07-30T10:00:00Z" },
    { id: "message-task", title: "Resolve payment retry issue", status: "todo", updatedAt: "2026-07-29T10:00:00Z" },
  ];
  const ranked = rankContextTasks(tasks, { message: "What remains for payment retry?", focus: { kind: "goal", id: "goal-1" } });
  assert.equal(ranked[0].id, "goal-task");
  assert.equal(ranked[1].id, "message-task");
});

test("entity resolution refuses ambiguous aliases", () => {
  const entities = [
    { id: "arya-human", name: "Arya", aliases: ["arya"] },
    { id: "arya-agent", name: "Arya Agent", aliases: ["arya"] },
  ];
  assert.equal(resolveUniqueEntity("arya", entities), null);
  assert.equal(resolveUniqueEntity("Arya Agent", entities)?.id, "arya-agent");
});

test("browser Supabase sessions remain valid when API bearer tokens are configured", () => {
  assert.equal(requestCredentialKind({ sessionToken: "session", hasSupabase: true, hasAccessTokens: true }), "session");
  assert.equal(requestCredentialKind({ bearerToken: "api-token", hasSupabase: true, hasAccessTokens: true }), "bearer");
  assert.equal(requestCredentialKind({ sessionToken: "session", hasSupabase: false, hasAccessTokens: true }), "none");
});

test("conversation scopes isolate global, goal, and person-agent histories", () => {
  assert.equal(resolveConversationScope({}, "chat").scopeKey, "global_chat:global");
  assert.equal(resolveConversationScope({ focusedReference: { kind: "goal", id: "goal-1", name: "Launch" } }).scopeKey, "scoped_chat:goal:goal-1");
  assert.equal(resolveConversationScope({ focusedReference: { kind: "person", id: "person-1", agentKey: "arya" } }).scopeKey, "person_agent:person:person-1");
});

test("stored and device conversation turns merge without duplicating overlap", () => {
  const stored = [
    { role: "user", content: "Add a launch task" },
    { role: "assistant", content: "I prepared a draft." },
  ];
  const client = [
    { role: "assistant", content: "I prepared a draft." },
    { role: "user", content: "Make it due tomorrow" },
  ];
  assert.deepEqual(mergeConversationTurns(stored, client), [
    ...stored,
    { role: "user", content: "Make it due tomorrow" },
  ]);
});

test("conversation digest keeps recent turns live and summarizes only older turns", () => {
  const messages = Array.from({ length: 20 }, (_, index) => ({
    role: index % 2 ? "assistant" : "user",
    content: `Turn ${index + 1}`,
  }));
  const digest = buildConversationDigest(messages);
  assert.match(digest, /Turn 1/);
  assert.match(digest, /Turn 4/);
  assert.doesNotMatch(digest, /Turn 5/);
});
