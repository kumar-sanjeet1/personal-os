import { useEffect, useMemo, useState } from "react";
import { BellRing } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { usePeople } from "@/hooks/usePeople";
import { useTasks } from "@/hooks/useTasks";
import { isOverdue } from "@/lib/dateUtils";

const SENT_KEY = "orbit.local-reminders.sent";
const REVIEW_KEY = "orbit.local-reminders.weekly-review";

function canNotify(): boolean {
  return typeof window !== "undefined" && "Notification" in window;
}

function sentSet(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    return new Set(JSON.parse(window.localStorage.getItem(SENT_KEY) || "[]"));
  } catch {
    return new Set();
  }
}

function rememberSent(id: string) {
  if (typeof window === "undefined") return;
  const set = sentSet();
  set.add(id);
  window.localStorage.setItem(SENT_KEY, JSON.stringify([...set].slice(-200)));
}

async function notifyOnce(id: string, title: string, body: string) {
  if (!canNotify() || Notification.permission !== "granted") return;
  const sent = sentSet();
  if (sent.has(id)) return;
  try {
    const registration = "serviceWorker" in navigator ? await navigator.serviceWorker.ready.catch(() => null) : null;
    if (registration?.showNotification) {
      await registration.showNotification(title, {
        body,
        icon: "/orbit-icon.svg",
        badge: "/orbit-icon.svg",
        tag: id,
      });
    } else {
      new Notification(title, { body, icon: "/orbit-icon.svg", tag: id });
    }
    rememberSent(id);
  } catch (error) {
    console.warn("Local reminder notification unavailable:", error);
    rememberSent(id);
  }
}

function weekStamp(date = new Date()): string {
  const start = new Date(date.getFullYear(), 0, 1);
  const diff = Math.floor((date.getTime() - start.getTime()) / 86400000);
  return `${date.getFullYear()}-${Math.ceil((diff + start.getDay() + 1) / 7)}`;
}

export function LocalReminderPrompt() {
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">(
    canNotify() ? Notification.permission : "unsupported",
  );
  const tasks = useTasks();
  const people = usePeople();

  const reminderCount = useMemo(() => {
    const now = Date.now();
    const dueSoon = (tasks.data ?? []).filter((task) => {
      if (!task.dueAt || ["done", "skipped"].includes(task.status)) return false;
      const due = new Date(task.dueAt).getTime();
      return !Number.isNaN(due) && due >= now && due - now <= 30 * 60_000;
    }).length;
    const overdueHigh = (tasks.data ?? []).filter((task) => task.priority === "High" && isOverdue(task.dueAt)).length;
    const followUps = (people.data ?? []).filter((person) => {
      if (!person.followUpAt) return false;
      const due = new Date(person.followUpAt).getTime();
      return !Number.isNaN(due) && due <= now;
    }).length;
    return dueSoon + overdueHigh + followUps + 1;
  }, [people.data, tasks.data]);

  useEffect(() => {
    if (permission !== "granted") return;
    const now = Date.now();
    for (const task of tasks.data ?? []) {
      if (!task.dueAt || ["done", "skipped"].includes(task.status)) continue;
      const due = new Date(task.dueAt).getTime();
      if (Number.isNaN(due)) continue;
      if (due >= now && due - now <= 30 * 60_000) {
        void notifyOnce(`due:${task.id}:${task.dueAt}`, `Due soon: ${task.title}`, task.time ? `At ${task.time}` : "Due in the next 30 minutes.");
      }
      if (task.priority === "High" && isOverdue(task.dueAt)) {
        void notifyOnce(`overdue:${task.id}:${task.dueAt}`, `High-priority overdue: ${task.title}`, "Decide whether to complete, reschedule, block, or shrink it.");
      }
    }
    for (const person of people.data ?? []) {
      if (!person.followUpAt) continue;
      const due = new Date(person.followUpAt).getTime();
      if (!Number.isNaN(due) && due <= now) {
        void notifyOnce(`follow:${person.id}:${person.followUpAt}`, `Follow up with ${person.name}`, person.role ?? "Delegated follow-up is due.");
      }
    }
    const day = new Date().getDay();
    const hour = new Date().getHours();
    const stamp = weekStamp();
    if (day === 0 && hour >= 16 && window.localStorage.getItem(REVIEW_KEY) !== stamp) {
      void notifyOnce(`weekly-review:${stamp}`, "Weekly review time", "Review plans, stale goals, and next-week focus in Orbit.");
      window.localStorage.setItem(REVIEW_KEY, stamp);
    }
  }, [people.data, permission, tasks.data]);

  async function enable() {
    if (!canNotify()) return;
    const next = await Notification.requestPermission();
    setPermission(next);
    if (next === "granted") toast.success("Local Orbit reminders enabled.");
    if (next === "denied") toast.info("No problem. Orbit Coach will keep reminders inside the app.");
  }

  if (permission !== "default") return null;

  return (
    <Card className="border-primary/20 bg-blue-50/50">
      <CardContent className="flex items-center gap-3 p-4">
        <BellRing className="h-5 w-5 shrink-0 text-orbit-primary" aria-hidden />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-foreground">Enable local reminders</div>
          <p className="text-xs text-muted-foreground">
            Get browser alerts for due tasks, overdue high-priority work, delegated follow-ups, and weekly review.
          </p>
        </div>
        <Button size="sm" onClick={enable}>
          Enable {reminderCount > 0 ? `(${reminderCount})` : ""}
        </Button>
      </CardContent>
    </Card>
  );
}
