import type { TaskStatus, TaskPriority } from "@/types/domain";

/**
 * Single source of visual constants. Feature components import status/priority/stream
 * styling from here — never hardcode hex or status→class maps inline.
 *
 * Accessibility: color is never the SOLE signal. Always pair these with a text label
 * (see STATUS_LABELS) and/or an icon.
 */

export const STATUS_STYLES: Record<TaskStatus, string> = {
  todo: "bg-slate-100 text-slate-700",
  progress: "bg-blue-50 text-orbit-primary",
  review: "bg-purple-50 text-purple-700",
  done: "bg-green-50 text-orbit-done",
  blocked: "bg-red-50 text-orbit-urgent",
  skipped: "bg-slate-100 text-slate-500 line-through",
};

export const STATUS_LABELS: Record<TaskStatus, string> = {
  todo: "To do",
  progress: "In progress",
  review: "In review",
  done: "Done",
  blocked: "Blocked",
  skipped: "Skipped",
};

export const PRIORITY_STYLES: Record<TaskPriority, string> = {
  High: "bg-red-50 text-orbit-urgent",
  Medium: "bg-amber-50 text-amber-700",
  Low: "bg-slate-100 text-slate-600",
};

/** Accent color per company stream. Falls back to primary for unknown streams. */
export const STREAM_ACCENT: Record<string, string> = {
  Tech: "text-orbit-primary",
  Marketing: "text-fuchsia-600",
  Business: "text-emerald-600",
  Operations: "text-amber-600",
};

export function streamAccent(name: string): string {
  return STREAM_ACCENT[name] ?? "text-orbit-primary";
}

export const UI_TOKENS = {
  radius: {
    sm: "rounded-lg",
    md: "rounded-xl",
    lg: "rounded-2xl",
    xl: "rounded-3xl",
    pill: "rounded-full",
  },
  surface: {
    card: "rounded-2xl border bg-card shadow-card",
    soft: "rounded-xl border bg-card",
    overlay: "bg-white/90 text-foreground backdrop-blur",
  },
  text: {
    title: "text-lg font-semibold tracking-tight text-foreground",
    section: "text-base font-semibold text-foreground",
    body: "text-sm leading-relaxed text-muted-foreground",
    meta: "text-xs text-muted-foreground",
    eyebrow: "text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground",
  },
} as const;
