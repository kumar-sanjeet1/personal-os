import { useEffect } from "react";
import { Link } from "react-router-dom";
import { AlarmClock, Bell, CheckCircle2, Sparkles, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { useCoachNotifications, useRunOrbitCoach, useUpdateCoachNotification } from "@/hooks/useCoach";
import { cn } from "@/lib/utils";
import type { CoachNotification, CoachNotificationSeverity } from "@/types/domain";

const AUTO_RUN_KEY = "orbit.coach.last-run-at";
const AUTO_RUN_INTERVAL_MS = 60 * 60_000;

const SEVERITY_STYLES: Record<CoachNotificationSeverity, string> = {
  urgent: "border-red-200 bg-red-50/80 text-red-950",
  warning: "border-amber-200 bg-amber-50/80 text-amber-950",
  info: "border-blue-200 bg-blue-50/80 text-blue-950",
  success: "border-emerald-200 bg-emerald-50/80 text-emerald-950",
};

function shouldAutoRun(): boolean {
  if (typeof window === "undefined") return false;
  const last = Number(window.localStorage.getItem(AUTO_RUN_KEY) ?? 0);
  return !last || Date.now() - last > AUTO_RUN_INTERVAL_MS;
}

function rememberAutoRun() {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(AUTO_RUN_KEY, String(Date.now()));
}

function NotificationIcon({ kind }: { kind: string }) {
  if (kind.includes("due") || kind.includes("follow")) return <AlarmClock className="h-4 w-4" aria-hidden />;
  if (kind.includes("goal")) return <CheckCircle2 className="h-4 w-4" aria-hidden />;
  return <Bell className="h-4 w-4" aria-hidden />;
}

function CoachCard({ item }: { item: CoachNotification }) {
  const update = useUpdateCoachNotification();

  function dismiss() {
    update
      .mutateAsync({ id: item.id, status: "dismissed" })
      .catch((err) => toast.error(err instanceof Error ? err.message : "Couldn't dismiss Coach signal."));
  }

  const content = (
    <div className={cn("rounded-2xl border p-3 shadow-card", SEVERITY_STYLES[item.severity])}>
      <div className="flex items-start gap-2">
        <span className="mt-0.5 shrink-0">
          <NotificationIcon kind={item.kind} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <h3 className="text-sm font-semibold leading-snug">{item.title}</h3>
            {item.status === "unread" && <Badge variant="primary">new</Badge>}
          </div>
          {item.body && <p className="mt-1 text-xs leading-relaxed opacity-80">{item.body}</p>}
        </div>
        <button
          type="button"
          onClick={(event) => {
            event.preventDefault();
            dismiss();
          }}
          disabled={update.isPending}
          className="rounded-full p-1 opacity-60 transition-opacity hover:bg-background/60 hover:opacity-100"
          aria-label="Dismiss Coach signal"
        >
          <X className="h-3.5 w-3.5" aria-hidden />
        </button>
      </div>
    </div>
  );

  return item.actionUrl ? <Link to={item.actionUrl}>{content}</Link> : content;
}

export function CoachPanel() {
  const notifications = useCoachNotifications({ status: "active", limit: 5 });
  const runCoach = useRunOrbitCoach();

  useEffect(() => {
    if (!shouldAutoRun() || runCoach.isPending) return;
    rememberAutoRun();
    runCoach.mutate(undefined, {
      onError: () => {
        // Keep Home quiet when the schema is not applied yet; manual run will show errors.
      },
    });
  }, [runCoach]);

  function run() {
    runCoach.mutate(undefined, {
      onSuccess: (result) => {
        rememberAutoRun();
        const bits = [
          result.createdNotifications ? `${result.createdNotifications} signal${result.createdNotifications === 1 ? "" : "s"}` : null,
          result.createdTasks ? `${result.createdTasks} task${result.createdTasks === 1 ? "" : "s"}` : null,
        ].filter(Boolean);
        toast.success(bits.length ? `Orbit Coach created ${bits.join(" and ")}.` : "Orbit Coach is up to date.");
      },
      onError: (err) => toast.error(err instanceof Error ? err.message : "Orbit Coach couldn't run."),
    });
  }

  const items = notifications.data ?? [];

  return (
    <section>
      <SectionHeader
        eyebrow="Proactive"
        title="Orbit Coach"
        action={
          <Button size="sm" variant="outline" onClick={run} disabled={runCoach.isPending}>
            <Sparkles className="h-3.5 w-3.5" aria-hidden />
            {runCoach.isPending ? "Checking…" : "Run"}
          </Button>
        }
      />

      {notifications.isLoading ? (
        <Card className="rounded-2xl shadow-card">
          <CardContent className="p-4 text-sm text-muted-foreground">Checking signals…</CardContent>
        </Card>
      ) : notifications.error ? (
        <Card className="rounded-2xl border-amber-200 bg-amber-50/70 shadow-card">
          <CardContent className="p-4 text-sm text-amber-900">
            Coach storage is not ready yet. Apply the Orbit Coach migration, then run again.
          </CardContent>
        </Card>
      ) : items.length > 0 ? (
        <div className="space-y-2.5">
          {items.map((item) => (
            <CoachCard key={item.id} item={item} />
          ))}
        </div>
      ) : (
        <Card className="rounded-2xl border-dashed shadow-card">
          <CardContent className="p-4 text-sm text-muted-foreground">
            No active Coach signals. Orbit will surface reminders, stale goals, and delegated follow-ups here.
          </CardContent>
        </Card>
      )}
    </section>
  );
}
