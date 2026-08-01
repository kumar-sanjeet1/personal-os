export function editDistance(left, right) {
  const a = String(left || "").toLowerCase();
  const b = String(right || "").toLowerCase();
  const row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    let diagonal = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const previous = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = previous;
    }
  }
  return row[b.length];
}

export function normalizeVoiceTranscript(rawTranscript, terms = []) {
  let normalizedTranscript = String(rawTranscript || "").trim();
  const corrections = [];
  const assignmentContext = /\b(assign|assigned|send|ask|tell|owner|worker|assignee|give|to)\b/i.test(normalizedTranscript);
  const orderedTerms = [...terms].sort((a, b) => String(b.canonicalText).length - String(a.canonicalText).length);

  for (const term of orderedTerms) {
    const canonical = String(term.canonicalText || "").trim();
    if (!canonical) continue;
    const candidates = [...(term.aliases || []), canonical].filter(Boolean).sort((a, b) => b.length - a.length);
    for (const candidate of candidates) {
      const alias = String(candidate).trim();
      if (!alias || alias.toLowerCase() === canonical.toLowerCase()) continue;
      const contextual = term.termType === "person" || term.termType === "agent";
      if (contextual && !assignmentContext && ["area", "casual", "cloud engineer"].includes(alias.toLowerCase())) continue;
      const escapedAlias = alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const pattern = new RegExp(`\\b${escapedAlias}\\b`, "i");
      const match = normalizedTranscript.match(pattern);
      if (!match) continue;
      normalizedTranscript = normalizedTranscript.replace(pattern, canonical);
      corrections.push({
        from: match[0],
        to: canonical,
        entityType: term.termType || "workspace",
        entityId: term.entityId || null,
        confidence: contextual && assignmentContext ? 0.98 : 0.95,
      });
      break;
    }
  }

  const words = normalizedTranscript.split(/\s+/);
  for (let index = 0; index < words.length; index += 1) {
    const clean = words[index].replace(/[^a-z0-9]/gi, "");
    if (clean.length < 5) continue;
    const match = orderedTerms.find((term) => {
      const canonical = String(term.canonicalText || "");
      return canonical.length >= 5 && !canonical.includes(" ") && editDistance(clean, canonical) === 1;
    });
    if (!match) continue;
    const canonical = String(match.canonicalText);
    const original = words[index];
    words[index] = original.replace(clean, canonical);
    corrections.push({ from: clean, to: canonical, entityType: match.termType || "workspace", entityId: match.entityId || null, confidence: 0.92 });
  }
  return { normalizedTranscript: words.join(" "), corrections };
}

export function computeGoalRollup(tasks, targetValue = null) {
  const included = tasks.filter((task) => task.contributesToGoal !== false && task.status !== "skipped");
  const completed = included.filter((task) => task.status === "done").length;
  const blocked = included.filter((task) => task.status === "blocked").length;
  const skipped = tasks.filter((task) => task.contributesToGoal !== false && task.status === "skipped").length;
  const excluded = tasks.filter((task) => task.contributesToGoal === false).length;
  const denominator = targetValue != null ? Number(targetValue) : included.length;
  const progress = denominator > 0 ? Math.min(100, Math.max(0, Math.round((completed / denominator) * 100))) : 0;
  const ready = denominator > 0 && completed >= denominator;
  return {
    included: included.length,
    completed,
    blocked,
    skipped,
    excluded,
    progress,
    health: ready ? "ready" : blocked > 0 ? "blocked" : included.length ? "in_progress" : "empty",
  };
}

export function canAgentUseCapability(actor, capability) {
  const key = String(actor?.agent_key || actor?.name || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  const capabilities = new Set(Array.isArray(actor?.capabilities) ? actor.capabilities : []);
  const claudeEngineer = key === "claude-engineer" || key === "engineering-agent";
  return capabilities.has(capability) || (claudeEngineer && ["task:create", "task:manage_assigned", "task:finalize_assigned"].includes(capability));
}

function contextTokens(value) {
  return new Set(String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").split(/\s+/).filter((token) => token.length > 2));
}

export function rankContextTasks(tasks, { message = "", focus = null, actorPersonId = null, nowMs = Date.now() } = {}) {
  const messageTokens = contextTokens(message);
  const score = (task) => {
    const taskTokens = contextTokens(`${task.title || ""} ${task.description || ""} ${task.stream || ""} ${task.project || ""} ${task.goal || ""}`);
    let value = [...taskTokens].filter((token) => messageTokens.has(token)).length * 8;
    if (focus?.kind === "task" && task.id === focus.id) value += 100;
    if (focus?.kind === "stream" && task.streamId === focus.id) value += 50;
    if (focus?.kind === "project" && task.projectId === focus.id) value += 60;
    if (focus?.kind === "goal" && task.goalId === focus.id) value += 70;
    if (focus?.kind === "person" && task.assigneeId === focus.id) value += 60;
    if (actorPersonId && task.assigneeId === actorPersonId) value += 15;
    if (["todo", "in_progress", "blocked", "review", "progress"].includes(String(task.status))) value += 6;
    if (task.dueAt) {
      const due = new Date(task.dueAt).getTime();
      if (Number.isFinite(due) && due <= nowMs + 86_400_000) value += 10;
    }
    return value;
  };
  return [...tasks].sort((left, right) => score(right) - score(left) || String(right.updatedAt || "").localeCompare(String(left.updatedAt || "")));
}

export function resolveUniqueEntity(name, entities) {
  const normalize = (value) => String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
  const wanted = normalize(name);
  if (!wanted) return null;
  const names = (entity) => [entity.name, ...(entity.aliases || [])].map(normalize).filter(Boolean);
  const exact = entities.filter((entity) => names(entity).includes(wanted));
  if (exact.length) return exact.length === 1 ? exact[0] : null;
  const matches = wanted.length >= 4
    ? entities.filter((entity) => names(entity).some((candidate) => candidate.includes(wanted) || wanted.includes(candidate)))
    : [];
  return matches.length === 1 ? matches[0] : null;
}

export function requestCredentialKind({ sessionToken = "", bearerToken = "", hasSupabase = false, hasAccessTokens = false } = {}) {
  if (!hasAccessTokens) return "local";
  if (String(sessionToken).trim() && hasSupabase) return "session";
  if (String(bearerToken).trim()) return "bearer";
  return "none";
}

export function resolveConversationScope(context = {}, surface = "chat") {
  const focus = context?.focusedReference || context?.focus || null;
  const normalizedSurface = focus?.kind === "person" && focus?.agentKey
    ? "person_agent"
    : focus
      ? "scoped_chat"
      : surface === "global_chat" || surface === "chat"
        ? "global_chat"
        : String(surface || "global_chat");
  const focusKey = focus?.kind && focus?.id ? `${focus.kind}:${focus.id}` : "global";
  return {
    surface: normalizedSurface,
    scopeKey: `${normalizedSurface}:${focusKey}`.slice(0, 320),
    focusKind: focus?.kind || null,
    focusId: focus?.id || null,
    focusLabel: focus?.name || null,
  };
}

export function mergeConversationTurns(storedMessages = [], clientTurns = [], limit = 30) {
  const stored = storedMessages
    .map((message) => ({ role: message.role, content: message.content }))
    .filter((message) => message.content?.trim());
  const client = clientTurns.filter((message) => message.content?.trim());
  const same = (left, right) => left?.role === right?.role && left?.content?.trim() === right?.content?.trim();
  let overlap = Math.min(stored.length, client.length);
  while (overlap > 0) {
    const offset = stored.length - overlap;
    if (client.slice(0, overlap).every((message, index) => same(stored[offset + index], message))) break;
    overlap -= 1;
  }
  return [...stored, ...client.slice(overlap)].slice(-Math.max(1, Number(limit) || 30));
}

export function buildConversationDigest(messages = [], { recentTurns = 16, maxOlderTurns = 18, maxLength = 4_000 } = {}) {
  const chronological = messages.filter((message) => message?.content?.trim());
  const older = chronological.slice(0, Math.max(0, chronological.length - recentTurns)).slice(-maxOlderTurns);
  if (!older.length) return null;
  return `Earlier conversation (automatic digest):\n${older
    .map((message) => `- ${message.role === "user" ? "User" : "Brain"}: ${String(message.content || "").replace(/\s+/g, " ").slice(0, 220)}`)
    .join("\n")}`.slice(0, maxLength);
}
