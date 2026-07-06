import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Check,
  ClipboardCheck,
  Clock3,
  History,
  MessageSquareText,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState, ErrorState } from "@/components/shared/EmptyState";
import { Markdown } from "@/components/shared/Markdown";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { TaskCardSkeleton } from "@/components/shared/TaskCardSkeleton";
import { useProjects } from "@/hooks/useProjects";
import { useStreams } from "@/hooks/useStreams";
import {
  useAddWorkspaceComment,
  useConvertWorkspaceItems,
  useUpdateWorkspaceStatus,
  useWorkspaceProposal,
} from "@/hooks/useWorkspace";
import { cn } from "@/lib/utils";
import { attributionLabel } from "@/lib/actor";
import type { WorkspaceProposal, WorkspaceProposalItem, WorkspaceProposalStatus } from "@/types/domain";

function formatDate(value: string | null) {
  if (!value) return "Not set";
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(value));
}

function statusLabel(status: WorkspaceProposalStatus) {
  return status === "needs_review"
    ? "Needs review"
    : status === "discussing"
      ? "Discussing"
      : status === "approved"
        ? "Approved"
        : status === "converted"
          ? "Converted"
          : "Rejected";
}

function statusBadge(status: WorkspaceProposalStatus) {
  if (status === "needs_review") return <Badge variant="warning">{statusLabel(status)}</Badge>;
  if (status === "discussing") return <Badge variant="primary">{statusLabel(status)}</Badge>;
  if (status === "approved" || status === "converted") return <Badge variant="success">{statusLabel(status)}</Badge>;
  return <Badge variant="neutral">{statusLabel(status)}</Badge>;
}

export function WorkspaceDetail() {
  const { proposalId } = useParams();
  const navigate = useNavigate();
  const { data: proposal, isLoading, error } = useWorkspaceProposal(proposalId);
  const { data: streams = [] } = useStreams({ areaKind: "work" });
  const { data: projects = [] } = useProjects();
  const streamMap = useMemo(() => new Map(streams.map((stream) => [stream.id, stream.name])), [streams]);
  const projectMap = useMemo(() => new Map(projects.map((project) => [project.id, project.name])), [projects]);

  if (isLoading) {
    return (
      <div className="space-y-3 animate-fade-in">
        <TaskCardSkeleton />
        <TaskCardSkeleton />
        <TaskCardSkeleton />
      </div>
    );
  }

  if (error) return <ErrorState message={(error as Error).message} />;
  if (!proposal) {
    return (
      <EmptyState
        icon={ClipboardCheck}
        title="Proposal not found"
        hint="It may have been deleted or moved."
        action={<Button onClick={() => navigate("/workspace")}>Back to Workspace</Button>}
      />
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <Link to="/workspace" className="inline-flex items-center gap-1 text-sm font-medium text-orbit-primary">
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Workspace
      </Link>

      <ProposalHero
        proposal={proposal}
        streamName={proposal.streamId ? streamMap.get(proposal.streamId) : undefined}
        projectName={proposal.projectId ? projectMap.get(proposal.projectId) : undefined}
      />

      <div className="grid gap-6 xl:grid-cols-[1.35fr_0.85fr]">
        <div className="space-y-6">
          <ExecutionBrief proposal={proposal} />
          <SuggestedItems proposal={proposal} streamMap={streamMap} projectMap={projectMap} />
        </div>
        <div className="space-y-6">
          <ApprovalPanel proposal={proposal} />
          <DiscussionPanel proposal={proposal} />
        </div>
      </div>
    </div>
  );
}

function ProposalHero({
  proposal,
  streamName,
  projectName,
}: {
  proposal: WorkspaceProposal;
  streamName?: string;
  projectName?: string;
}) {
  const labels = [
    streamName && `Stream: ${streamName}`,
    projectName && `Project: ${projectName}`,
    proposal.productName && `Product: ${proposal.productName}`,
    proposal.clientName && `Client: ${proposal.clientName}`,
  ].filter(Boolean) as string[];
  return (
    <div className="rounded-3xl border bg-gradient-to-br from-blue-50 via-card to-violet-50 p-5 shadow-card">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          {statusBadge(proposal.status)}
          <Badge variant={proposal.priority === "High" ? "destructive" : proposal.priority === "Low" ? "neutral" : "warning"}>
            {proposal.priority}
          </Badge>
          {proposal.sourceAgentKey && (
            <Badge variant="primary">
              <Sparkles aria-hidden />
              {proposal.sourceAgentKey}
            </Badge>
          )}
          <Badge variant="neutral">
            <Clock3 aria-hidden />
            {formatDate(proposal.updatedAt)}
          </Badge>
        </div>
        <div>
          <h1 className="text-2xl font-semibold leading-tight tracking-tight text-foreground">{proposal.title}</h1>
          {labels.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {labels.map((label) => <Badge key={label} variant="neutral">{label}</Badge>)}
            </div>
          )}
        </div>
        <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">{proposal.summary}</p>
      </div>
    </div>
  );
}

function ExecutionBrief({ proposal }: { proposal: WorkspaceProposal }) {
  return (
    <section className="space-y-3">
      <SectionHeader eyebrow="Execution brief" title="Plan to review" />
      <Card>
        <CardContent className="space-y-5 p-4">
          <BriefBlock title="Recommended plan">
            {proposal.planMd ? (
              <Markdown content={proposal.planMd} />
            ) : (
              <p className="text-sm leading-relaxed text-muted-foreground">{proposal.summary}</p>
            )}
          </BriefBlock>

          {proposal.impact && (
            <BriefBlock title="Expected impact">
              <p className="text-sm leading-relaxed text-muted-foreground">{proposal.impact}</p>
            </BriefBlock>
          )}

          {proposal.expectedOutcome && (
            <BriefBlock title="Expected outcome">
              <p className="text-sm leading-relaxed text-muted-foreground">{proposal.expectedOutcome}</p>
            </BriefBlock>
          )}

          {proposal.evidence.length > 0 && (
            <BriefBlock title="Context / evidence">
              <ul className="space-y-1.5">
                {proposal.evidence.map((item) => (
                  <li key={item} className="text-sm text-muted-foreground">• {item}</li>
                ))}
              </ul>
            </BriefBlock>
          )}

          {proposal.risks.length > 0 && (
            <BriefBlock title="Risks / blockers">
              <ul className="space-y-1.5">
                {proposal.risks.map((item) => (
                  <li key={item} className="flex items-start gap-2 text-sm text-muted-foreground">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </BriefBlock>
          )}
        </CardContent>
      </Card>
    </section>
  );
}

function BriefBlock({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h2 className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">{title}</h2>
      {children}
    </div>
  );
}

function SuggestedItems({
  proposal,
  streamMap,
  projectMap,
}: {
  proposal: WorkspaceProposal;
  streamMap: Map<string, string>;
  projectMap: Map<string, string>;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const convert = useConvertWorkspaceItems(proposal.id);
  const openItems = useMemo(
    () => proposal.items.filter((item) => !item.convertedTaskId),
    [proposal.items],
  );

  useEffect(() => {
    setSelected(openItems.map((item) => item.id));
  }, [openItems]);

  function toggle(id: string) {
    setSelected((current) => current.includes(id) ? current.filter((itemId) => itemId !== id) : [...current, id]);
  }

  async function convertSelected() {
    try {
      const result = await convert.mutateAsync(selected);
      toast.success(`Converted ${result.tasks.length} item(s) into tasks.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to convert items.");
    }
  }

  return (
    <section className="space-y-3">
      <SectionHeader
        eyebrow="Suggested work"
        title="Approval queue"
        action={
          <Button
            size="sm"
            onClick={convertSelected}
            disabled={convert.isPending || selected.length === 0}
          >
            <ClipboardCheck className="h-4 w-4" aria-hidden />
            Convert selected
          </Button>
        }
      />
      <div className="space-y-3">
        {proposal.items.length === 0 ? (
          <EmptyState icon={ClipboardCheck} title="No task items" hint="This proposal is a plan-only brief." />
        ) : (
          proposal.items.map((item) => (
            <ProposalItemCard
              key={item.id}
              item={item}
              selected={selected.includes(item.id)}
              onToggle={() => toggle(item.id)}
              streamName={(item.streamId ?? proposal.streamId) ? streamMap.get((item.streamId ?? proposal.streamId)!) : undefined}
              projectName={(item.projectId ?? proposal.projectId) ? projectMap.get((item.projectId ?? proposal.projectId)!) : undefined}
            />
          ))
        )}
      </div>
    </section>
  );
}

function ProposalItemCard({
  item,
  selected,
  onToggle,
  streamName,
  projectName,
}: {
  item: WorkspaceProposalItem;
  selected: boolean;
  onToggle: () => void;
  streamName?: string;
  projectName?: string;
}) {
  const converted = Boolean(item.convertedTaskId);
  const scopeLabels = [
    streamName && `Stream: ${streamName}`,
    projectName && `Project: ${projectName}`,
  ].filter(Boolean) as string[];
  return (
    <Card className={cn(selected && !converted && "border-primary/40 bg-blue-50/30")}>
      <CardContent className="flex gap-3 p-4">
        <input
          type="checkbox"
          checked={converted || selected}
          disabled={converted}
          onChange={onToggle}
          className="mt-1 h-4 w-4 rounded border-input accent-blue-600"
          aria-label={`Select ${item.title}`}
        />
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-foreground">{item.title}</h3>
            <Badge variant={item.priority === "High" ? "destructive" : item.priority === "Low" ? "neutral" : "warning"}>
              {item.priority}
            </Badge>
            {converted && <Badge variant="success">Task created</Badge>}
            {item.suggestedAgentKey && <Badge variant="primary">{item.suggestedAgentKey}</Badge>}
          </div>
          {item.description && <p className="text-sm leading-relaxed text-muted-foreground">{item.description}</p>}
          <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
            {item.effortMinutes != null && <span>{item.effortMinutes}m effort</span>}
            {scopeLabels.map((label) => <Badge key={label} variant="neutral">{label}</Badge>)}
            {item.tags.map((tag) => <Badge key={tag} variant="neutral">{tag}</Badge>)}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function ApprovalPanel({ proposal }: { proposal: WorkspaceProposal }) {
  const updateStatus = useUpdateWorkspaceStatus(proposal.id);

  async function setStatus(status: WorkspaceProposalStatus, note: string) {
    try {
      await updateStatus.mutateAsync({ status, note });
      toast.success(status === "approved" ? "Plan approved." : status === "rejected" ? "Plan rejected." : "Revision requested.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update proposal.");
    }
  }

  return (
    <section className="space-y-3">
      <SectionHeader eyebrow="Decision" title="Approval controls" />
      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="grid grid-cols-2 gap-2">
            <Button
              size="sm"
              onClick={() => setStatus("approved", "Plan approved by admin.")}
              disabled={updateStatus.isPending || proposal.status === "approved"}
            >
              <Check className="h-4 w-4" aria-hidden />
              Approve plan
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setStatus("discussing", "Revision requested by admin.")}
              disabled={updateStatus.isPending}
            >
              <RefreshCw className="h-4 w-4" aria-hidden />
              Request revision
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="col-span-2 text-orbit-urgent"
              onClick={() => setStatus("rejected", "Plan rejected by admin.")}
              disabled={updateStatus.isPending || proposal.status === "rejected"}
            >
              <X className="h-4 w-4" aria-hidden />
              Reject
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Approval records intent. Converting selected items creates actual TripzOS tasks.
          </p>
        </CardContent>
      </Card>
    </section>
  );
}

function DiscussionPanel({ proposal }: { proposal: WorkspaceProposal }) {
  const [comment, setComment] = useState("");
  const addComment = useAddWorkspaceComment(proposal.id);

  async function submit() {
    if (!comment.trim()) return;
    try {
      await addComment.mutateAsync(comment);
      setComment("");
      toast.success("Comment added.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add comment.");
    }
  }

  const comments = [...proposal.comments].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const events = [...proposal.events].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  return (
    <section className="space-y-3">
      <SectionHeader eyebrow="Discussion" title="Comments" />
      <Card>
        <CardContent className="space-y-3 p-4">
          <Textarea
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            placeholder="Comment for agents or your future self..."
          />
          <Button size="sm" onClick={submit} disabled={addComment.isPending || !comment.trim()}>
            <MessageSquareText className="h-4 w-4" aria-hidden />
            Add comment
          </Button>
        </CardContent>
      </Card>

      <div className="space-y-2">
        {comments.length === 0 ? (
          <EmptyState icon={MessageSquareText} title="No discussion yet" hint="Comments from you and agents will appear here." />
        ) : (
          comments.map((comment) => <CommentCard key={comment.id} comment={comment} />)
        )}
      </div>

      <div className="space-y-2 pt-3">
        <SectionHeader eyebrow="Audit" title="System history" />
        {events.length === 0 ? (
          <EmptyState icon={History} title="No history yet" hint="Approvals, revisions, and conversions will appear here." />
        ) : (
          events.map((event) => <EventCard key={event.id} event={event} />)
        )}
      </div>
    </section>
  );
}

function actorLabel(comment: WorkspaceProposal["comments"][number]) {
  if (comment.authorName) return comment.authorName;
  if (comment.authorAgentKey) return comment.authorAgentKey;
  if (comment.authorUserId) return "TripzOS user";
  return comment.source;
}

function sourceLabel(source: string) {
  if (source === "pwa") return "TripzOS app";
  if (source === "pwa_chat") return "Brain chat";
  if (source === "mcp") return "MCP";
  return source.replace(/_/g, " ");
}

function eventTitle(eventType: string) {
  if (eventType === "created") return "Proposal created";
  if (eventType === "commented") return "Comment recorded";
  if (eventType === "approved") return "Plan approved";
  if (eventType === "discussing") return "Revision requested";
  if (eventType === "converted") return "Items converted";
  if (eventType === "rejected") return "Plan rejected";
  return eventType.replace(/_/g, " ");
}

function CommentCard({ comment }: { comment: WorkspaceProposal["comments"][number] }) {
  return (
    <Card>
      <CardContent className="space-y-2 p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
              {actorLabel(comment).slice(0, 2).toUpperCase()}
            </div>
            <div>
              <p className="text-xs font-semibold text-foreground">{actorLabel(comment)}</p>
              <p className="text-[11px] text-muted-foreground">{sourceLabel(comment.source)} · {formatDate(comment.createdAt)}</p>
            </div>
          </div>
          <Badge variant={comment.authorAgentKey ? "primary" : "neutral"}>{comment.authorRole || (comment.authorAgentKey ? "Agent" : "User")}</Badge>
        </div>
        <p className="text-sm leading-relaxed text-muted-foreground">{comment.body}</p>
      </CardContent>
    </Card>
  );
}

function EventCard({ event }: { event: WorkspaceProposal["events"][number] }) {
  return (
    <Card>
      <CardContent className="flex gap-3 p-3">
        <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-secondary text-muted-foreground">
          <History className="h-3.5 w-3.5" aria-hidden />
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-semibold capitalize text-foreground">{eventTitle(event.eventType)}</p>
            <Badge variant="neutral">{sourceLabel(event.source)}</Badge>
            <span className="text-[11px] text-muted-foreground">{attributionLabel(event, event.source)}</span>
            <span className="text-[11px] text-muted-foreground">{formatDate(event.createdAt)}</span>
          </div>
          {event.note && <p className="text-sm leading-relaxed text-muted-foreground">{event.note}</p>}
        </div>
      </CardContent>
    </Card>
  );
}
