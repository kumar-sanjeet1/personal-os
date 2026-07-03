import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, BookOpenText, Check, Clock3, History, Pencil, Plus, Sparkles, X } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState, ErrorState } from "@/components/shared/EmptyState";
import { Markdown } from "@/components/shared/Markdown";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { TaskCardSkeleton } from "@/components/shared/TaskCardSkeleton";
import { ContextBrainButton } from "@/features/assistant/ContextBrainButton";
import { defaultStreamKnowledgeBody } from "@/data/streamKnowledge";
import { useOrbitSession } from "@/hooks/useOrbitSession";
import { useStreams } from "@/hooks/useStreams";
import { attributionLabel } from "@/lib/actor";
import {
  useDecideStreamKnowledgeUpdate,
  useInitializeStreamKnowledge,
  useProposeStreamKnowledgeUpdate,
  useSaveStreamKnowledge,
  useStreamKnowledge,
} from "@/hooks/useStreamKnowledge";
import type { Stream, StreamKnowledgeEvent, StreamKnowledgeUpdateProposal } from "@/types/domain";

function formatDate(value?: string | null) {
  if (!value) return "Not set";
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(value));
}

function sourceLabel(source: string) {
  if (source === "pwa") return "TripzOS app";
  if (source === "pwa_chat") return "Brain chat";
  if (source === "mcp") return "MCP";
  if (source === "external_api") return "External API";
  return source.replace(/_/g, " ");
}

function eventLabel(type: string) {
  if (type === "created") return "Knowledge created";
  if (type === "manual_edit") return "Manual edit";
  if (type === "update_proposed") return "Update proposed";
  if (type === "update_approved") return "Update approved";
  if (type === "update_rejected") return "Update rejected";
  return type.replace(/_/g, " ");
}

function isKnowledgeAdmin(role?: string, isOwner?: boolean) {
  return Boolean(isOwner || role === "owner" || role === "admin");
}

export function StreamKnowledgePage() {
  const { streamId } = useParams();
  const navigate = useNavigate();
  const { data: streams, isLoading: streamsLoading } = useStreams({ areaKind: "work" });
  const orbit = useOrbitSession();
  const stream = streams?.find((item) => item.id === streamId);
  const isAdmin = isKnowledgeAdmin(orbit.data?.role, orbit.data?.isWorkspaceOwner);

  const { data, isLoading, error } = useStreamKnowledge(streamId);
  const [editing, setEditing] = useState(false);
  const [summary, setSummary] = useState("");
  const [bodyMd, setBodyMd] = useState("");

  const initialize = useInitializeStreamKnowledge(stream ?? { id: "", name: "Stream", color: null, areaId: null, areaKind: "work" });
  const save = useSaveStreamKnowledge(stream ?? { id: "", name: "Stream", color: null, areaId: null, areaKind: "work" });
  const propose = useProposeStreamKnowledgeUpdate(streamId ?? "");
  const decide = useDecideStreamKnowledgeUpdate(streamId ?? "");

  const reference = useMemo(() => stream ? ({
    kind: "stream" as const,
    id: stream.id,
    name: `${stream.name} Knowledge`,
    area: "work" as const,
    streamId: stream.id,
  }) : null, [stream]);

  useEffect(() => {
    if (data?.knowledge) {
      setSummary(data.knowledge.summary);
      setBodyMd(data.knowledge.bodyMd);
    } else if (stream) {
      setSummary("");
      setBodyMd(defaultStreamKnowledgeBody(stream.name));
    }
  }, [data?.knowledge, stream]);

  if (streamsLoading || isLoading || orbit.isLoading) {
    return (
      <div className="space-y-3 animate-fade-in">
        <TaskCardSkeleton />
        <TaskCardSkeleton />
        <TaskCardSkeleton />
      </div>
    );
  }

  if (error) return <ErrorState message={(error as Error).message} />;
  if (!stream) {
    return (
      <EmptyState
        icon={BookOpenText}
        title="Stream not found"
        hint="This work stream does not exist or you do not have access."
        action={<Button onClick={() => navigate("/work")}>Back to Work</Button>}
      />
    );
  }

  async function handleInitialize() {
    try {
      await initialize.mutateAsync();
      toast.success("Stream knowledge initialized.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to initialize knowledge.");
    }
  }

  async function handleSave() {
    try {
      await save.mutateAsync({ bodyMd, summary });
      setEditing(false);
      toast.success("Stream knowledge saved.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save knowledge.");
    }
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <Link to={`/work/${stream.id}`} className="inline-flex items-center gap-1 text-sm font-medium text-orbit-primary">
        <ArrowLeft className="h-4 w-4" aria-hidden />
        {stream.name}
      </Link>

      <div className="rounded-3xl border bg-gradient-to-br from-blue-50 via-card to-violet-50 p-5 shadow-card">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="primary">
                <BookOpenText aria-hidden />
                Stream Knowledge
              </Badge>
              <Badge variant="neutral">v{data?.knowledge?.version ?? 0}</Badge>
              {(data?.pendingUpdates.length ?? 0) > 0 && <Badge variant="warning">{data?.pendingUpdates.length} pending</Badge>}
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">{stream.name} Knowledge</h1>
            <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
              Canonical context for this stream: current objective, constraints, decisions, risks, metrics, and agent instructions.
            </p>
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Clock3 className="h-3.5 w-3.5" aria-hidden />
              Last updated {formatDate(data?.knowledge?.updatedAt)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {reference && <ContextBrainButton reference={reference} label="Ask Brain" />}
            {isAdmin && data?.knowledge && (
              <Button variant="outline" size="sm" onClick={() => setEditing((next) => !next)}>
                <Pencil className="h-4 w-4" aria-hidden />
                {editing ? "Preview" : "Edit"}
              </Button>
            )}
          </div>
        </div>
      </div>

      {!data?.knowledge ? (
        <EmptyState
          icon={BookOpenText}
          title="Knowledge has not been initialized"
          hint="Create the first structured markdown document so humans and agents have a source of truth."
          action={
            isAdmin ? (
              <Button onClick={handleInitialize} disabled={initialize.isPending}>
                <Plus className="h-4 w-4" aria-hidden />
                Initialize knowledge
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-6 xl:grid-cols-[1.35fr_0.85fr]">
          <div className="space-y-6">
            <section className="space-y-3">
              <SectionHeader
                eyebrow="Canonical"
                title="Readable stream source"
                action={isAdmin && editing ? <Button size="sm" onClick={handleSave} disabled={save.isPending}>Save</Button> : undefined}
              />
              <Card>
                <CardContent className="space-y-4 p-4">
                  {editing ? (
                    <>
                      <label className="space-y-1">
                        <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Summary</span>
                        <Textarea value={summary} onChange={(event) => setSummary(event.target.value)} rows={3} />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Markdown</span>
                        <Textarea value={bodyMd} onChange={(event) => setBodyMd(event.target.value)} rows={24} />
                      </label>
                    </>
                  ) : (
                    <>
                      {data.knowledge.summary && (
                        <div className="rounded-2xl border bg-secondary/40 p-3 text-sm text-muted-foreground">
                          {data.knowledge.summary}
                        </div>
                      )}
                      <Markdown content={data.knowledge.bodyMd} />
                    </>
                  )}
                </CardContent>
              </Card>
            </section>
          </div>

          <div className="space-y-6">
            <PendingUpdates
              updates={data.pendingUpdates}
              isAdmin={isAdmin}
              isPending={decide.isPending}
              onDecision={(updateId, decision) => decide.mutateAsync({ updateId, decision })
                .then(() => toast.success(decision === "approved" ? "Knowledge update approved." : "Knowledge update rejected."))
                .catch((err) => toast.error(err instanceof Error ? err.message : "Failed to update proposal."))}
            />
            {isAdmin && <SuggestUpdateForm isPending={propose.isPending} onSubmit={(patchMd, reason) => propose.mutateAsync({ patchMd, reason })} />}
            <KnowledgeHistory events={data.events} />
          </div>
        </div>
      )}
    </div>
  );
}

function PendingUpdates({
  updates,
  isAdmin,
  isPending,
  onDecision,
}: {
  updates: StreamKnowledgeUpdateProposal[];
  isAdmin: boolean;
  isPending: boolean;
  onDecision: (updateId: string, decision: "approved" | "rejected") => Promise<unknown>;
}) {
  return (
    <section className="space-y-3">
      <SectionHeader eyebrow="Review" title="Pending updates" />
      {updates.length === 0 ? (
        <EmptyState icon={Sparkles} title="No pending updates" hint="Agent and admin suggestions will appear here before changing the canonical document." />
      ) : (
        <div className="space-y-3">
          {updates.map((update) => (
            <Card key={update.id}>
              <CardContent className="space-y-3 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="warning">Pending</Badge>
                  <Badge variant={update.authorAgentKey ? "primary" : "neutral"}>{update.authorName ?? update.authorAgentKey ?? "TripzOS user"}</Badge>
                  {update.authorRole && <Badge variant="neutral">{update.authorRole}</Badge>}
                  <span className="text-xs text-muted-foreground">{sourceLabel(update.source)} - {formatDate(update.createdAt)}</span>
                </div>
                <p className="text-sm font-medium text-foreground">{update.reason}</p>
                <div className="rounded-2xl border bg-secondary/30 p-3">
                  <Markdown content={update.patchMd} />
                </div>
                {(update.sourceTaskId || update.sourceProposalId) && (
                  <p className="text-xs text-muted-foreground">
                    Source: {update.sourceTaskId ? `task ${update.sourceTaskId}` : ""}{update.sourceTaskId && update.sourceProposalId ? " - " : ""}{update.sourceProposalId ? `proposal ${update.sourceProposalId}` : ""}
                  </p>
                )}
                {isAdmin && (
                  <div className="grid grid-cols-2 gap-2">
                    <Button size="sm" onClick={() => void onDecision(update.id, "approved")} disabled={isPending}>
                      <Check className="h-4 w-4" aria-hidden />
                      Approve
                    </Button>
                    <Button size="sm" variant="outline" className="text-orbit-urgent" onClick={() => void onDecision(update.id, "rejected")} disabled={isPending}>
                      <X className="h-4 w-4" aria-hidden />
                      Reject
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </section>
  );
}

function SuggestUpdateForm({
  isPending,
  onSubmit,
}: {
  isPending: boolean;
  onSubmit: (patchMd: string, reason: string) => Promise<unknown>;
}) {
  const [reason, setReason] = useState("");
  const [patchMd, setPatchMd] = useState("");
  async function submit() {
    if (!reason.trim() || !patchMd.trim()) return;
    try {
      await onSubmit(patchMd, reason);
      setReason("");
      setPatchMd("");
      toast.success("Knowledge update proposed.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to propose update.");
    }
  }
  return (
    <section className="space-y-3">
      <SectionHeader eyebrow="Draft" title="Suggest update" />
      <Card>
        <CardContent className="space-y-3 p-4">
          <Textarea value={reason} onChange={(event) => setReason(event.target.value)} rows={2} placeholder="Why should knowledge change?" />
          <Textarea value={patchMd} onChange={(event) => setPatchMd(event.target.value)} rows={7} placeholder="Markdown update to append after approval..." />
          <Button size="sm" onClick={submit} disabled={isPending || !reason.trim() || !patchMd.trim()}>
            <Plus className="h-4 w-4" aria-hidden />
            Create update proposal
          </Button>
        </CardContent>
      </Card>
    </section>
  );
}

function KnowledgeHistory({ events }: { events: StreamKnowledgeEvent[] }) {
  return (
    <section className="space-y-3">
      <SectionHeader eyebrow="Audit" title="Knowledge history" />
      {events.length === 0 ? (
        <EmptyState icon={History} title="No history yet" hint="Knowledge edits and agent suggestions will be recorded here." />
      ) : (
        <div className="space-y-2">
          {events.map((event) => (
            <Card key={event.id}>
              <CardContent className="space-y-1 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-xs font-semibold text-foreground">{eventLabel(event.eventType)}</p>
                  <Badge variant="neutral">{sourceLabel(event.source)}</Badge>
                  <span className="text-[11px] text-muted-foreground">{attributionLabel({
                    actorName: event.authorName,
                    actorAgentKey: event.authorAgentKey,
                    actorUserId: event.authorUserId,
                    actorSource: event.source,
                  }, event.source)}</span>
                  <span className="text-[11px] text-muted-foreground">{formatDate(event.createdAt)}</span>
                </div>
                {event.note && <p className="text-sm leading-relaxed text-muted-foreground">{event.note}</p>}
                {(event.beforeVersion || event.afterVersion) && (
                  <p className="text-xs text-muted-foreground">
                    Version {event.beforeVersion ?? "-"} {"->"} {event.afterVersion ?? "-"}
                  </p>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </section>
  );
}
