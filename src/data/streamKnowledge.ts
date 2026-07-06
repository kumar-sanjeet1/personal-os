import { supabase } from "@/lib/supabase";
import {
  dbStreamKnowledgeEventToUi,
  dbStreamKnowledgeToUi,
  dbStreamKnowledgeUpdateProposalToUi,
} from "@/data/mapper";
import type {
  SourceChannel,
  StreamKnowledgeEventInsert,
  StreamKnowledgeInsert,
  StreamKnowledgeUpdate,
  StreamKnowledgeUpdateProposalInsert,
} from "@/types/database";
import type {
  Stream,
  StreamKnowledge,
  StreamKnowledgeBundle,
  StreamKnowledgeEvent,
  StreamKnowledgeUpdateProposal,
  AuditActor,
} from "@/types/domain";
import { authorInsert } from "@/lib/actor";

export function defaultStreamKnowledgeBody(streamName: string) {
  return `# ${streamName} Stream Knowledge

## Current Objective
- Define what this stream is trying to achieve right now.

## Active Projects
- List active projects and their current state.

## Known Constraints
- Add constraints agents and humans must respect.

## Recent Decisions
- Add important decisions with dates and rationale.

## Current Risks / Blockers
- Track risks, blockers, and repeated problems.

## Completed Meaningful Work
- Record meaningful completed outcomes, not every small task.

## Metrics / Signals
- Add numbers, qualitative signals, and leading indicators.

## Agent Instructions
- Agents must read this knowledge before proposing or working on stream tasks.
- Agents should propose updates after meaningful task completion.

## Open Questions
- Add questions that need admin clarification.
`;
}

function summarizeBody(body: string) {
  const firstBullet = body
    .split("\n")
    .map((line) => line.trim())
    .find((line) => line.startsWith("- ") && line.length > 3);
  return (firstBullet?.replace(/^-+\s*/, "") || "Canonical stream knowledge is ready to be filled.").slice(0, 240);
}

async function loadKnowledge(streamId: string): Promise<StreamKnowledge | null> {
  const { data, error } = await supabase
    .from("stream_knowledge")
    .select("*")
    .eq("stream_id", streamId)
    .maybeSingle();
  if (error) throw new Error(`Failed to load stream knowledge: ${error.message}`);
  return data ? dbStreamKnowledgeToUi(data) : null;
}

async function loadPendingUpdates(streamId: string): Promise<StreamKnowledgeUpdateProposal[]> {
  const { data, error } = await supabase
    .from("stream_knowledge_update_proposals")
    .select("*")
    .eq("stream_id", streamId)
    .eq("status", "pending")
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Failed to load knowledge updates: ${error.message}`);
  return (data ?? []).map(dbStreamKnowledgeUpdateProposalToUi);
}

async function loadEvents(streamId: string): Promise<StreamKnowledgeEvent[]> {
  const { data, error } = await supabase
    .from("stream_knowledge_events")
    .select("*")
    .eq("stream_id", streamId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new Error(`Failed to load knowledge history: ${error.message}`);
  return (data ?? []).map(dbStreamKnowledgeEventToUi);
}

async function appendEvent(input: StreamKnowledgeEventInsert) {
  const { error } = await supabase.from("stream_knowledge_events").insert(input);
  if (error) console.error("stream_knowledge_events append failed (non-fatal):", error.message);
}

export async function fetchStreamKnowledgeBundle(streamId: string): Promise<StreamKnowledgeBundle> {
  const [knowledge, pendingUpdates, events] = await Promise.all([
    loadKnowledge(streamId),
    loadPendingUpdates(streamId),
    loadEvents(streamId),
  ]);
  return { knowledge, pendingUpdates, events };
}

export async function initializeStreamKnowledge(
  ownerId: string,
  stream: Stream,
  userId?: string | null,
  actor?: AuditActor | null,
): Promise<StreamKnowledgeBundle> {
  const existing = await loadKnowledge(stream.id);
  if (existing) return fetchStreamKnowledgeBundle(stream.id);

  const bodyMd = defaultStreamKnowledgeBody(stream.name);
  const row: StreamKnowledgeInsert = {
    owner_id: ownerId,
    stream_id: stream.id,
    title: `${stream.name} Stream Knowledge`,
    summary: summarizeBody(bodyMd),
    body_md: bodyMd,
    version: 1,
    source: "pwa",
    created_by_user_id: userId ?? null,
    updated_by_user_id: userId ?? null,
  };
  const { data, error } = await supabase.from("stream_knowledge").insert(row).select("*").single();
  if (error) throw new Error(`Failed to initialize stream knowledge: ${error.message}`);
  await appendEvent({
    owner_id: ownerId,
    stream_id: stream.id,
    knowledge_id: data.id,
    event_type: "created",
    note: "Canonical stream knowledge initialized.",
    after_version: 1,
    source: "pwa",
    author_user_id: userId ?? null,
    ...authorInsert(actor),
  });
  return fetchStreamKnowledgeBundle(stream.id);
}

export async function saveStreamKnowledge(
  ownerId: string,
  stream: Stream,
  bodyMd: string,
  summary?: string,
  userId?: string | null,
  actor?: AuditActor | null,
): Promise<StreamKnowledgeBundle> {
  const existing = await loadKnowledge(stream.id);
  const now = new Date().toISOString();
  if (!existing) {
    const { data, error } = await supabase
      .from("stream_knowledge")
      .insert({
        owner_id: ownerId,
        stream_id: stream.id,
        title: `${stream.name} Stream Knowledge`,
        summary: summary?.trim() || summarizeBody(bodyMd),
        body_md: bodyMd,
        version: 1,
        source: "pwa",
        created_by_user_id: userId ?? null,
        updated_by_user_id: userId ?? null,
      })
      .select("*")
      .single();
    if (error) throw new Error(`Failed to save stream knowledge: ${error.message}`);
    await appendEvent({
      owner_id: ownerId,
      stream_id: stream.id,
      knowledge_id: data.id,
      event_type: "created",
      note: "Canonical stream knowledge created manually.",
      after_version: 1,
      source: "pwa",
      author_user_id: userId ?? null,
      ...authorInsert(actor),
    });
  } else {
    const nextVersion = existing.version + 1;
    const patch: StreamKnowledgeUpdate = {
      summary: summary?.trim() || summarizeBody(bodyMd),
      body_md: bodyMd,
      version: nextVersion,
      source: "pwa",
      updated_by_user_id: userId ?? null,
      updated_by_agent_key: null,
      updated_at: now,
    };
    const { error } = await supabase
      .from("stream_knowledge")
      .update(patch)
      .eq("id", existing.id)
      .eq("owner_id", ownerId);
    if (error) throw new Error(`Failed to save stream knowledge: ${error.message}`);
    await appendEvent({
      owner_id: ownerId,
      stream_id: stream.id,
      knowledge_id: existing.id,
      event_type: "manual_edit",
      note: "Canonical stream knowledge edited manually.",
      before_version: existing.version,
      after_version: nextVersion,
      source: "pwa",
      author_user_id: userId ?? null,
      ...authorInsert(actor),
    });
  }
  return fetchStreamKnowledgeBundle(stream.id);
}

export async function proposeStreamKnowledgeUpdate(
  ownerId: string,
  streamId: string,
  patchMd: string,
  reason: string,
  userId?: string | null,
  source: SourceChannel = "pwa",
  actor?: AuditActor | null,
): Promise<StreamKnowledgeBundle> {
  const knowledge = await loadKnowledge(streamId);
  const proposal: StreamKnowledgeUpdateProposalInsert = {
    owner_id: ownerId,
    stream_id: streamId,
    knowledge_id: knowledge?.id ?? null,
    patch_md: patchMd.trim(),
    reason: reason.trim(),
    source,
    author_user_id: userId ?? null,
    ...authorInsert(actor),
  };
  const { data, error } = await supabase
    .from("stream_knowledge_update_proposals")
    .insert(proposal)
    .select("*")
    .single();
  if (error) throw new Error(`Failed to propose stream knowledge update: ${error.message}`);
  await appendEvent({
    owner_id: ownerId,
    stream_id: streamId,
    knowledge_id: knowledge?.id ?? null,
    update_proposal_id: data.id,
    event_type: "update_proposed",
    note: reason.trim(),
    patch_md: patchMd.trim(),
    source,
    author_user_id: userId ?? null,
    ...authorInsert(actor),
  });
  return fetchStreamKnowledgeBundle(streamId);
}

export async function decideStreamKnowledgeUpdate(
  ownerId: string,
  updateId: string,
  decision: "approved" | "rejected",
  userId?: string | null,
  actor?: AuditActor | null,
): Promise<StreamKnowledgeBundle> {
  const { data: proposal, error: proposalError } = await supabase
    .from("stream_knowledge_update_proposals")
    .select("*")
    .eq("id", updateId)
    .eq("owner_id", ownerId)
    .single();
  if (proposalError) throw new Error(`Failed to load knowledge update: ${proposalError.message}`);
  if (proposal.status !== "pending") return fetchStreamKnowledgeBundle(proposal.stream_id);

  const knowledge = await loadKnowledge(proposal.stream_id);
  const now = new Date().toISOString();
  const { error: statusError } = await supabase
    .from("stream_knowledge_update_proposals")
    .update({
      status: decision,
      decided_by_user_id: userId ?? null,
      decided_at: now,
      updated_at: now,
    })
    .eq("id", updateId)
    .eq("owner_id", ownerId);
  if (statusError) throw new Error(`Failed to update knowledge proposal: ${statusError.message}`);

  if (decision === "rejected") {
    await appendEvent({
      owner_id: ownerId,
      stream_id: proposal.stream_id,
      knowledge_id: knowledge?.id ?? null,
      update_proposal_id: updateId,
      event_type: "update_rejected",
      note: proposal.reason,
      patch_md: proposal.patch_md,
      source: "pwa",
      author_user_id: userId ?? null,
      ...authorInsert(actor),
    });
    return fetchStreamKnowledgeBundle(proposal.stream_id);
  }

  const baseBody = knowledge?.bodyMd || defaultStreamKnowledgeBody("Stream");
  const nextVersion = (knowledge?.version ?? 0) + 1;
  const nextBody = `${baseBody.trim()}\n\n---\n\n## Approved Knowledge Update - ${new Date().toLocaleDateString()}\n\n${proposal.patch_md.trim()}\n`;
  if (knowledge) {
    const { error } = await supabase
      .from("stream_knowledge")
      .update({
        body_md: nextBody,
        summary: summarizeBody(nextBody),
        version: nextVersion,
        source: "pwa",
        updated_by_user_id: userId ?? null,
        updated_at: now,
      })
      .eq("id", knowledge.id)
      .eq("owner_id", ownerId);
    if (error) throw new Error(`Failed to apply knowledge update: ${error.message}`);
  } else {
    const { error } = await supabase.from("stream_knowledge").insert({
      owner_id: ownerId,
      stream_id: proposal.stream_id,
      title: "Stream Knowledge",
      summary: summarizeBody(nextBody),
      body_md: nextBody,
      version: nextVersion,
      source: "pwa",
      created_by_user_id: userId ?? null,
      updated_by_user_id: userId ?? null,
    });
    if (error) throw new Error(`Failed to create stream knowledge: ${error.message}`);
  }
  const latest = await loadKnowledge(proposal.stream_id);
  await appendEvent({
    owner_id: ownerId,
    stream_id: proposal.stream_id,
    knowledge_id: latest?.id ?? knowledge?.id ?? null,
    update_proposal_id: updateId,
    event_type: "update_approved",
    note: proposal.reason,
    patch_md: proposal.patch_md,
    before_version: knowledge?.version ?? null,
    after_version: nextVersion,
      source: "pwa",
      author_user_id: userId ?? null,
      ...authorInsert(actor),
    });
  return fetchStreamKnowledgeBundle(proposal.stream_id);
}
