import { supabase } from "@/lib/supabase";
import type {
  WorkspaceProposal,
  WorkspaceProposalStatus,
  WorkspaceProposalItem,
  Task,
  AuditActor,
} from "@/types/domain";
import type {
  WorkspaceProposalInsert,
  WorkspaceProposalItemInsert,
  WorkspaceProposalUpdate,
  SourceChannel,
} from "@/types/database";
import { dbWorkspaceProposalToUi, dbTaskToUi, uiPriorityToDb, type TaskRowJoined } from "@/data/mapper";
import { authorInsert, eventActorInsert } from "@/lib/actor";

const WORKSPACE_TASK_SELECT = `
  *,
  stream:streams ( id, name, area:areas ( kind ) ),
  project:projects ( id, name ),
  goal:goals ( id, title ),
  assignee:people!tasks_assignee_id_fkey ( id, name )
` as const;

export type WorkspaceProposalItemInput = {
  title: string;
  description?: string | null;
  priority?: WorkspaceProposalItem["priority"];
  effortMinutes?: number | null;
  suggestedAssigneeId?: string | null;
  suggestedAgentKey?: string | null;
  streamId?: string | null;
  projectId?: string | null;
  goalId?: string | null;
  tags?: string[];
};

export type WorkspaceProposalInput = {
  title: string;
  summary?: string;
  priority?: WorkspaceProposal["priority"];
  sourceAgentKey?: string | null;
  sourceChannel?: SourceChannel;
  area?: string;
  streamId?: string | null;
  projectId?: string | null;
  clientName?: string | null;
  productName?: string | null;
  impact?: string | null;
  evidence?: string[];
  risks?: string[];
  planMd?: string | null;
  expectedOutcome?: string | null;
  metadata?: Record<string, unknown>;
  items?: WorkspaceProposalItemInput[];
};

async function loadProposal(id: string): Promise<WorkspaceProposal | null> {
  const { data: proposal, error } = await supabase
    .from("workspace_proposals")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Failed to load workspace proposal: ${error.message}`);
  if (!proposal) return null;

  const [items, comments, events] = await Promise.all([
    supabase
      .from("workspace_proposal_items")
      .select("*")
      .eq("proposal_id", id)
      .order("sort_order", { ascending: true }),
    supabase
      .from("workspace_comments")
      .select("*")
      .eq("proposal_id", id)
      .order("created_at", { ascending: true }),
    supabase
      .from("workspace_events")
      .select("*")
      .eq("proposal_id", id)
      .order("created_at", { ascending: true }),
  ]);
  if (items.error) throw new Error(`Failed to load proposal items: ${items.error.message}`);
  if (comments.error) throw new Error(`Failed to load proposal comments: ${comments.error.message}`);
  if (events.error) throw new Error(`Failed to load proposal events: ${events.error.message}`);
  return dbWorkspaceProposalToUi(proposal, items.data ?? [], comments.data ?? [], events.data ?? []);
}

export async function fetchWorkspaceProposals(): Promise<WorkspaceProposal[]> {
  const { data, error } = await supabase
    .from("workspace_proposals")
    .select("*")
    .order("updated_at", { ascending: false });
  if (error) throw new Error(`Failed to load workspace proposals: ${error.message}`);
  const proposals = await Promise.all((data ?? []).map((row) => loadProposal(row.id)));
  return proposals.filter((proposal): proposal is WorkspaceProposal => proposal !== null);
}

export async function fetchWorkspaceProposal(id: string): Promise<WorkspaceProposal | null> {
  return loadProposal(id);
}

async function appendWorkspaceEvent(
  ownerId: string,
  proposalId: string,
  eventType: string,
  note?: string | null,
  source: SourceChannel = "pwa",
  after?: Record<string, unknown>,
  actor?: AuditActor | null,
) {
  const { error } = await supabase.from("workspace_events").insert({
    owner_id: ownerId,
    proposal_id: proposalId,
    event_type: eventType,
    note: note ?? null,
    after_value: (after ?? null) as never,
    source,
    ...eventActorInsert(actor, source),
  });
  if (error) console.error("workspace_events append failed (non-fatal):", error.message);
}

export async function createWorkspaceProposal(
  ownerId: string,
  input: WorkspaceProposalInput,
  actor?: AuditActor | null,
): Promise<WorkspaceProposal> {
  const row: WorkspaceProposalInsert = {
    owner_id: ownerId,
    title: input.title.trim(),
    summary: input.summary ?? "",
    priority: uiPriorityToDb(input.priority ?? "Medium"),
    source_agent_key: input.sourceAgentKey ?? null,
    source_channel: input.sourceChannel ?? "mcp",
    area: input.area ?? "work",
    stream_id: input.streamId ?? null,
    project_id: input.projectId ?? null,
    client_name: input.clientName ?? null,
    product_name: input.productName ?? null,
    impact: input.impact ?? null,
    evidence: (input.evidence ?? []) as never,
    risks: (input.risks ?? []) as never,
    plan_md: input.planMd ?? null,
    expected_outcome: input.expectedOutcome ?? null,
    metadata: (input.metadata ?? {}) as never,
  };
  const { data, error } = await supabase.from("workspace_proposals").insert(row).select("*").single();
  if (error) throw new Error(`Failed to create workspace proposal: ${error.message}`);

  const items = (input.items ?? []).map((item, index): WorkspaceProposalItemInsert => ({
    owner_id: ownerId,
    proposal_id: data.id,
    title: item.title.trim(),
    description: item.description ?? null,
    priority: uiPriorityToDb(item.priority ?? input.priority ?? "Medium"),
    effort_minutes: item.effortMinutes ?? null,
    suggested_assignee_id: item.suggestedAssigneeId ?? null,
    suggested_agent_key: item.suggestedAgentKey ?? null,
    stream_id: item.streamId ?? input.streamId ?? null,
    project_id: item.projectId ?? input.projectId ?? null,
    goal_id: item.goalId ?? null,
    tags: item.tags ?? [],
    sort_order: index,
  }));
  if (items.length) {
    const { error: itemError } = await supabase.from("workspace_proposal_items").insert(items);
    if (itemError) throw new Error(`Failed to create proposal items: ${itemError.message}`);
  }
  await appendWorkspaceEvent(ownerId, data.id, "created", "Workspace proposal created", input.sourceChannel ?? "mcp", undefined, actor);
  const proposal = await loadProposal(data.id);
  if (!proposal) throw new Error("Workspace proposal disappeared after creation.");
  return proposal;
}

export async function addWorkspaceComment(
  ownerId: string,
  proposalId: string,
  body: string,
  authorUserId?: string | null,
  authorAgentKey?: string | null,
  source: SourceChannel = "pwa",
  actor?: AuditActor | null,
): Promise<WorkspaceProposal> {
  const { error } = await supabase.from("workspace_comments").insert({
    owner_id: ownerId,
    proposal_id: proposalId,
    author_user_id: authorUserId ?? null,
    author_agent_key: authorAgentKey ?? null,
    ...authorInsert(actor),
    body: body.trim(),
    source,
  });
  if (error) throw new Error(`Failed to add workspace comment: ${error.message}`);
  await appendWorkspaceEvent(ownerId, proposalId, "commented", body.trim(), source, undefined, actor);
  await supabase
    .from("workspace_proposals")
    .update({ updated_at: new Date().toISOString() })
    .eq("id", proposalId);
  const proposal = await loadProposal(proposalId);
  if (!proposal) throw new Error("Workspace proposal not found after comment.");
  return proposal;
}

export async function updateWorkspaceProposalStatus(
  ownerId: string,
  proposalId: string,
  status: WorkspaceProposalStatus,
  note?: string,
  actor?: AuditActor | null,
): Promise<WorkspaceProposal> {
  const now = new Date().toISOString();
  const patch: WorkspaceProposalUpdate = { status, updated_at: now };
  if (status === "approved") patch.approved_at = now;
  if (status === "rejected") patch.rejected_at = now;
  if (status === "converted") patch.converted_at = now;
  const { error } = await supabase.from("workspace_proposals").update(patch).eq("id", proposalId);
  if (error) throw new Error(`Failed to update workspace proposal: ${error.message}`);
  await appendWorkspaceEvent(ownerId, proposalId, status, note ?? `Status changed to ${status}`, "pwa", undefined, actor);
  const proposal = await loadProposal(proposalId);
  if (!proposal) throw new Error("Workspace proposal not found after status update.");
  return proposal;
}

async function resolveAgentAssignee(ownerId: string, agentKey?: string | null): Promise<string | null> {
  if (!agentKey) return null;
  const { data, error } = await supabase
    .from("people")
    .select("id,agent_key,role,name")
    .eq("owner_id", ownerId)
    .limit(200);
  if (error) throw new Error(`Failed to resolve suggested agent: ${error.message}`);
  const normalized = agentKey.toLowerCase();
  return (
    data.find((person) =>
      person.agent_key?.toLowerCase() === normalized ||
      person.role?.toLowerCase() === `agent:${normalized}` ||
      person.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") === normalized,
    )?.id ?? null
  );
}

export async function convertWorkspaceItemsToTasks(
  ownerId: string,
  proposalId: string,
  itemIds: string[],
  actor?: AuditActor | null,
): Promise<{ proposal: WorkspaceProposal; tasks: Task[] }> {
  const proposal = await loadProposal(proposalId);
  if (!proposal) throw new Error("Workspace proposal not found.");
  const selected = proposal.items.filter((item) => itemIds.includes(item.id) && !item.convertedTaskId);
  if (selected.length === 0) throw new Error("No unconverted proposal items selected.");

  const created: Task[] = [];
  for (const item of selected) {
    const assigneeId = item.suggestedAssigneeId ?? (await resolveAgentAssignee(ownerId, item.suggestedAgentKey));
    const { data, error } = await supabase
      .from("tasks")
      .insert({
        owner_id: ownerId,
        title: item.title,
        description: item.description,
        stream_id: item.streamId ?? proposal.streamId,
        project_id: item.projectId ?? proposal.projectId,
        goal_id: item.goalId,
        assignee_id: assigneeId,
        status: "todo",
        priority: uiPriorityToDb(item.priority),
        due_at: null,
        effort_minutes: item.effortMinutes,
        tags: Array.from(new Set([...(item.tags ?? []), "workspace-approved"])),
        flexibility: "flexible",
      })
      .select(WORKSPACE_TASK_SELECT)
      .single();
    if (error) throw new Error(`Failed to convert "${item.title}" to task: ${error.message}`);
    const task = dbTaskToUi(data as TaskRowJoined);
    created.push(task);

    await supabase.from("task_events").insert({
      owner_id: ownerId,
      task_id: task.id,
      event_type: "workspace_converted",
      note: `Created from workspace proposal: ${proposal.title}`,
      after_value: { proposalId, itemId: item.id } as never,
      source: "pwa",
      ...eventActorInsert(actor, "pwa"),
    });

    const now = new Date().toISOString();
    const { error: itemError } = await supabase
      .from("workspace_proposal_items")
      .update({ approved_at: now, converted_task_id: task.id, updated_at: now })
      .eq("id", item.id);
    if (itemError) throw new Error(`Failed to mark proposal item converted: ${itemError.message}`);
  }

  const now = new Date().toISOString();
  const { error: statusError } = await supabase
    .from("workspace_proposals")
    .update({ status: "converted", converted_at: now, updated_at: now })
    .eq("id", proposalId);
  if (statusError) throw new Error(`Failed to mark proposal converted: ${statusError.message}`);
  await appendWorkspaceEvent(
    ownerId,
    proposalId,
    "converted",
    `Converted ${created.length} item(s) into tasks.`,
    "pwa",
    { taskIds: created.map((task) => task.id) },
    actor,
  );
  const updated = await loadProposal(proposalId);
  if (!updated) throw new Error("Workspace proposal not found after conversion.");
  return { proposal: updated, tasks: created };
}
