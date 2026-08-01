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

const NUMBER_WORD_VALUES = Object.freeze({
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50,
  sixty: 60, seventy: 70, eighty: 80, ninety: 90,
});

function spokenNumberValue(phrase) {
  const words = String(phrase || "").toLowerCase().split(/[\s-]+/).filter(Boolean);
  if (!words.length) return null;
  if (words.every((word) => /^\d+$/.test(word))) return Number(words.join(""));
  if (words.some((word) => !(word in NUMBER_WORD_VALUES) && word !== "hundred" && word !== "thousand" && word !== "and")) return null;

  const meaningful = words.filter((word) => word !== "and");
  // STT commonly renders 150 as "one fifty" and 356 as "three fifty six".
  if (meaningful.length >= 2 && NUMBER_WORD_VALUES[meaningful[0]] >= 1 && NUMBER_WORD_VALUES[meaningful[0]] <= 9 && !meaningful.includes("hundred") && !meaningful.includes("thousand")) {
    let tail = 0;
    for (const word of meaningful.slice(1)) tail += NUMBER_WORD_VALUES[word];
    if (tail >= 10 && tail <= 99) return NUMBER_WORD_VALUES[meaningful[0]] * 100 + tail;
  }

  let total = 0;
  let current = 0;
  for (const word of meaningful) {
    if (word === "hundred") current = Math.max(1, current) * 100;
    else if (word === "thousand") {
      total += Math.max(1, current) * 1000;
      current = 0;
    } else current += NUMBER_WORD_VALUES[word];
  }
  const value = total + current;
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

export function normalizeReadableId(value, expectedKind = null) {
  const compact = String(value || "").trim().toUpperCase().replace(/[\s_#]+/g, "").replace(/^([A-Z]{1,2})-?/, "$1-");
  const match = compact.match(/^(TS|GL)-([1-9][0-9]*)$/);
  if (!match) return null;
  const kind = match[1] === "TS" ? "task" : "goal";
  if (expectedKind && kind !== expectedKind) return null;
  return { kind, publicId: `${match[1]}-${Number(match[2])}`, number: Number(match[2]) };
}

export function normalizeSpokenReadableIds(input) {
  const numberWord = "zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|and";
  const pattern = new RegExp(`\\b(t(?:ee)?[\\s.-]*s|g(?:ee)?[\\s.-]*l)\\s*[-#:]?\\s*(\\d+|(?:${numberWord})(?:[\\s-]+(?:${numberWord})){0,5})`, "gi");
  const corrections = [];
  const normalizedTranscript = String(input || "").replace(pattern, (matched, prefix, numberPhrase) => {
    const number = /^\d+$/.test(numberPhrase) ? Number(numberPhrase) : spokenNumberValue(numberPhrase);
    if (!Number.isSafeInteger(number) || number < 1) return matched;
    const publicId = /^t/i.test(prefix) ? `TS-${number}` : `GL-${number}`;
    corrections.push({ from: matched, to: publicId, entityType: /^t/i.test(prefix) ? "task" : "goal", entityId: null, confidence: 0.99 });
    return publicId;
  });
  return { normalizedTranscript, corrections };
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
  const readableIds = normalizeSpokenReadableIds(words.join(" "));
  return { normalizedTranscript: readableIds.normalizedTranscript, corrections: [...corrections, ...readableIds.corrections] };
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
  const capabilities = new Set(Array.isArray(actor?.capabilities) ? actor.capabilities : []);
  return capabilities.has(capability);
}

function contextTokens(value) {
  return new Set(String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").split(/\s+/).filter((token) => token.length > 2));
}

export function rankContextTasks(tasks, { message = "", focus = null, actorPersonId = null, nowMs = Date.now() } = {}) {
  const messageTokens = contextTokens(message);
  const readableMatch = String(message || "").match(/\bT\s*S[\s_#-]*[1-9][0-9]*\b/i);
  const referencedPublicId = readableMatch ? normalizeReadableId(readableMatch[0], "task")?.publicId : null;
  const score = (task) => {
    const taskTokens = contextTokens(`${task.title || ""} ${task.description || ""} ${task.stream || ""} ${task.project || ""} ${task.goal || ""}`);
    let value = [...taskTokens].filter((token) => messageTokens.has(token)).length * 8;
    if (referencedPublicId && task.publicId === referencedPublicId) value += 200;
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
