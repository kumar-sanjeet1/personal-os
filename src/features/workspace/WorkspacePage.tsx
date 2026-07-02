import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ClipboardList, Layers3, MessageSquareText, Sparkles } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, ErrorState } from "@/components/shared/EmptyState";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { TaskCardSkeleton } from "@/components/shared/TaskCardSkeleton";
import { useProjects } from "@/hooks/useProjects";
import { useStreams } from "@/hooks/useStreams";
import { useWorkspaceProposals } from "@/hooks/useWorkspace";
import type { WorkspaceProposal, WorkspaceProposalStatus } from "@/types/domain";

const STATUS_GROUPS: { status: WorkspaceProposalStatus; label: string; eyebrow: string }[] = [
  { status: "needs_review", label: "Needs Review", eyebrow: "New" },
  { status: "discussing", label: "Discussing", eyebrow: "Feedback" },
  { status: "approved", label: "Approved", eyebrow: "Ready" },
  { status: "converted", label: "Converted", eyebrow: "Shipped to tasks" },
  { status: "rejected", label: "Rejected", eyebrow: "Closed" },
];

type WorkspaceTab = "all" | WorkspaceProposalStatus;
type WorkspaceView = "board" | "compact";
type WorkspaceGroupBy = "status" | "stream" | "agent";

const WORKSPACE_TABS: { value: WorkspaceTab; label: string }[] = [
  { value: "all", label: "All" },
  ...STATUS_GROUPS.map((group) => ({ value: group.status, label: group.label })),
];

function statusBadge(status: WorkspaceProposalStatus) {
  if (status === "needs_review") return <Badge variant="warning">Needs review</Badge>;
  if (status === "discussing") return <Badge variant="primary">Discussing</Badge>;
  if (status === "approved") return <Badge variant="success">Approved</Badge>;
  if (status === "converted") return <Badge variant="success">Converted</Badge>;
  return <Badge variant="neutral">Rejected</Badge>;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(value));
}

export function WorkspacePage() {
  const { data, isLoading, error } = useWorkspaceProposals();
  const { data: streams = [] } = useStreams({ areaKind: "work" });
  const { data: projects = [] } = useProjects();
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("all");
  const [view, setView] = useState<WorkspaceView>("board");
  const [groupBy, setGroupBy] = useState<WorkspaceGroupBy>("status");
  const [streamFilter, setStreamFilter] = useState("all");

  const streamMap = useMemo(() => new Map(streams.map((stream) => [stream.id, stream.name])), [streams]);
  const projectMap = useMemo(() => new Map(projects.map((project) => [project.id, project.name])), [projects]);
  const counts = useMemo(() => {
    const statusCounts = new Map<WorkspaceTab, number>([["all", data?.length ?? 0]]);
    STATUS_GROUPS.forEach((group) => {
      statusCounts.set(group.status, data?.filter((proposal) => proposal.status === group.status).length ?? 0);
    });
    return statusCounts;
  }, [data]);

  const streamOptions = useMemo(() => {
    const ids = new Set((data ?? []).map((proposal) => proposal.streamId).filter(Boolean) as string[]);
    return streams.filter((stream) => ids.has(stream.id));
  }, [data, streams]);

  const filtered = useMemo(() => {
    return (data ?? []).filter((proposal) => {
      if (activeTab !== "all" && proposal.status !== activeTab) return false;
      if (streamFilter !== "all" && proposal.streamId !== streamFilter) return false;
      return true;
    });
  }, [activeTab, data, streamFilter]);

  const grouped = useMemo(() => {
    const groups = new Map<string, { label: string; eyebrow: string; proposals: WorkspaceProposal[] }>();
    const add = (key: string, label: string, eyebrow: string, proposal: WorkspaceProposal) => {
      if (!groups.has(key)) groups.set(key, { label, eyebrow, proposals: [] });
      groups.get(key)!.proposals.push(proposal);
    };
    filtered.forEach((proposal) => {
      if (groupBy === "stream") {
        const label = proposal.streamId ? streamMap.get(proposal.streamId) ?? "Unknown stream" : "Unscoped";
        add(proposal.streamId ?? "unscoped", label, "Stream", proposal);
      } else if (groupBy === "agent") {
        const label = proposal.sourceAgentKey ?? "Manual / unknown";
        add(label, label, "Source", proposal);
      } else {
        const status = STATUS_GROUPS.find((group) => group.status === proposal.status);
        add(proposal.status, status?.label ?? proposal.status, status?.eyebrow ?? "Status", proposal);
      }
    });
    return Array.from(groups.values());
  }, [filtered, groupBy, streamMap]);

  return (
    <div className="space-y-6 animate-fade-in">
      <SectionHeader
        eyebrow="Agent workbench"
        title="Workspace"
        action={
          <Badge variant="primary">
            <Sparkles aria-hidden />
            Admin only
          </Badge>
        }
      />

      <div className="rounded-3xl border bg-gradient-to-br from-blue-50 via-card to-violet-50 p-5 shadow-card">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
            <ClipboardList className="h-5 w-5" aria-hidden />
          </div>
          <div className="space-y-1">
            <h1 className="text-lg font-semibold tracking-tight text-foreground">Agent proposals before execution</h1>
            <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
              Research agents can push plans here, you discuss and approve them, then selected items become real TripzOS tasks for people or OpenClaw agents.
            </p>
          </div>
        </div>
      </div>

      {!isLoading && !error && data && data.length > 0 && (
        <div className="space-y-3 rounded-3xl border bg-card p-3 shadow-card">
          <div className="flex gap-2 overflow-x-auto pb-1">
            {WORKSPACE_TABS.map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => setActiveTab(tab.value)}
                className={[
                  "whitespace-nowrap rounded-2xl border px-3 py-2 text-sm font-semibold transition",
                  activeTab === tab.value
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-secondary/40 text-muted-foreground hover:text-foreground",
                ].join(" ")}
              >
                {tab.label}
                <span className="ml-2 rounded-full bg-background/30 px-1.5 text-xs">{counts.get(tab.value) ?? 0}</span>
              </button>
            ))}
          </div>

          <div className="grid gap-2 md:grid-cols-3">
            <ConfigSelect label="Group" value={groupBy} onChange={(value) => setGroupBy(value as WorkspaceGroupBy)}>
              <option value="status">Status</option>
              <option value="stream">Stream</option>
              <option value="agent">Source agent</option>
            </ConfigSelect>
            <ConfigSelect label="Stream" value={streamFilter} onChange={setStreamFilter}>
              <option value="all">All streams</option>
              {streamOptions.map((stream) => (
                <option key={stream.id} value={stream.id}>{stream.name}</option>
              ))}
            </ConfigSelect>
            <div className="flex items-end gap-2">
              <Button size="sm" variant={view === "board" ? "default" : "outline"} onClick={() => setView("board")} className="flex-1">
                Board
              </Button>
              <Button size="sm" variant={view === "compact" ? "default" : "outline"} onClick={() => setView("compact")} className="flex-1">
                Compact
              </Button>
            </div>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-2">
          <TaskCardSkeleton />
          <TaskCardSkeleton />
          <TaskCardSkeleton />
        </div>
      ) : error ? (
        <ErrorState message={(error as Error).message} />
      ) : !data || data.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No workspace proposals yet"
          hint="Scheduled and research agents will submit larger plans here before they become execution tasks."
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Layers3}
          title="No proposals match this view"
          hint="Try switching tabs, clearing the stream filter, or grouping by status."
        />
      ) : (
        <div className="space-y-6">
          {grouped.map((group) => {
            return (
              <section key={`${group.eyebrow}:${group.label}`}>
                <SectionHeader eyebrow={`${group.eyebrow} · ${group.proposals.length}`} title={group.label} />
                <div className={view === "board" ? "grid gap-3 lg:grid-cols-2" : "space-y-2"}>
                  {group.proposals.map((proposal) => (
                    <WorkspaceProposalCard
                      key={proposal.id}
                      proposal={proposal}
                      compact={view === "compact"}
                      streamName={proposal.streamId ? streamMap.get(proposal.streamId) : undefined}
                      projectName={proposal.projectId ? projectMap.get(proposal.projectId) : undefined}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

function WorkspaceProposalCard({
  proposal,
  compact,
  streamName,
  projectName,
}: {
  proposal: WorkspaceProposal;
  compact: boolean;
  streamName?: string;
  projectName?: string;
}) {
  const latestComment = proposal.comments[proposal.comments.length - 1];
  const convertedCount = proposal.items.filter((item) => item.convertedTaskId).length;
  const openCount = proposal.items.length - convertedCount;
  const labels = [
    streamName && `Stream: ${streamName}`,
    projectName && `Project: ${projectName}`,
    proposal.productName && `Product: ${proposal.productName}`,
    proposal.clientName && `Client: ${proposal.clientName}`,
  ].filter(Boolean) as string[];
  const latestActor = latestComment?.authorAgentKey ?? (latestComment?.authorUserId ? "Admin" : latestComment?.source);

  return (
    <Link to={`/workspace/${proposal.id}`} className="block rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1">
      <Card className="h-full transition-shadow hover:shadow-md">
        <CardContent className={compact ? "grid gap-3 p-4 md:grid-cols-[1fr_auto] md:items-center" : "space-y-4 p-4"}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                {statusBadge(proposal.status)}
                <Badge variant={proposal.priority === "High" ? "destructive" : proposal.priority === "Low" ? "neutral" : "warning"}>
                  {proposal.priority}
                </Badge>
                {proposal.sourceAgentKey && <Badge variant="primary">{proposal.sourceAgentKey}</Badge>}
              </div>
              <h2 className="line-clamp-2 text-sm font-semibold leading-snug text-foreground">{proposal.title}</h2>
            </div>
            <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
          </div>

          {!compact && <p className="line-clamp-3 text-sm leading-relaxed text-muted-foreground">{proposal.summary || "No summary provided yet."}</p>}

          <div className={compact ? "grid grid-cols-3 gap-2 text-xs md:min-w-64" : "grid grid-cols-3 gap-2 text-xs"}>
            <MiniStat label="Items" value={proposal.items.length} />
            <MiniStat label="Open" value={openCount} />
            <MiniStat label="Comments" value={proposal.comments.length} />
          </div>

          <div className={compact ? "space-y-2 md:col-span-2" : "space-y-2 border-t pt-3"}>
            {labels.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {labels.map((label) => (
                  <Badge key={label} variant="neutral">{label}</Badge>
                ))}
              </div>
            )}
            {proposal.impact && <p className="line-clamp-2 text-xs text-muted-foreground">Impact: {proposal.impact}</p>}
            {latestComment ? (
              <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
                <MessageSquareText className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                <span className="line-clamp-2">{latestActor ? `${latestActor}: ` : ""}{latestComment.body}</span>
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">Updated {formatDate(proposal.updatedAt)}</p>
            )}
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}

function ConfigSelect({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <label className="space-y-1">
      <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 w-full rounded-2xl border bg-background px-3 text-sm font-medium text-foreground outline-none focus:ring-2 focus:ring-ring"
      >
        {children}
      </select>
    </label>
  );
}

function MiniStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border bg-secondary/40 px-2.5 py-2">
      <div className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="text-sm font-semibold text-foreground">{value}</div>
    </div>
  );
}
