import { Link } from "react-router-dom";
import { ArrowRight, ClipboardList, MessageSquareText, Sparkles } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, ErrorState } from "@/components/shared/EmptyState";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { TaskCardSkeleton } from "@/components/shared/TaskCardSkeleton";
import { useWorkspaceProposals } from "@/hooks/useWorkspace";
import type { WorkspaceProposal, WorkspaceProposalStatus } from "@/types/domain";

const STATUS_GROUPS: { status: WorkspaceProposalStatus; label: string; eyebrow: string }[] = [
  { status: "needs_review", label: "Needs Review", eyebrow: "New" },
  { status: "discussing", label: "Discussing", eyebrow: "Feedback" },
  { status: "approved", label: "Approved", eyebrow: "Ready" },
  { status: "converted", label: "Converted", eyebrow: "Shipped to tasks" },
  { status: "rejected", label: "Rejected", eyebrow: "Closed" },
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
      ) : (
        <div className="space-y-6">
          {STATUS_GROUPS.map((group) => {
            const proposals = data.filter((proposal) => proposal.status === group.status);
            if (proposals.length === 0) return null;
            return (
              <section key={group.status}>
                <SectionHeader eyebrow={group.eyebrow} title={group.label} />
                <div className="grid gap-3 lg:grid-cols-2">
                  {proposals.map((proposal) => (
                    <WorkspaceProposalCard key={proposal.id} proposal={proposal} />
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

function WorkspaceProposalCard({ proposal }: { proposal: WorkspaceProposal }) {
  const latestComment = proposal.comments[proposal.comments.length - 1];
  const convertedCount = proposal.items.filter((item) => item.convertedTaskId).length;
  const context = [proposal.clientName, proposal.productName].filter(Boolean).join(" / ");

  return (
    <Link to={`/workspace/${proposal.id}`} className="block rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1">
      <Card className="h-full transition-shadow hover:shadow-md">
        <CardContent className="space-y-4 p-4">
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

          <p className="line-clamp-3 text-sm leading-relaxed text-muted-foreground">{proposal.summary || "No summary provided yet."}</p>

          <div className="grid grid-cols-3 gap-2 text-xs">
            <MiniStat label="Items" value={proposal.items.length} />
            <MiniStat label="Converted" value={convertedCount} />
            <MiniStat label="Comments" value={proposal.comments.length} />
          </div>

          <div className="space-y-2 border-t pt-3">
            {context && <p className="text-xs font-medium text-foreground">{context}</p>}
            {proposal.impact && <p className="line-clamp-2 text-xs text-muted-foreground">Impact: {proposal.impact}</p>}
            {latestComment ? (
              <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
                <MessageSquareText className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                <span className="line-clamp-2">{latestComment.body}</span>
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

function MiniStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border bg-secondary/40 px-2.5 py-2">
      <div className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="text-sm font-semibold text-foreground">{value}</div>
    </div>
  );
}
