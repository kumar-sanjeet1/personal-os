import { Ban, Check, CircleDashed, CircleDot, ClipboardCheck, SkipForward } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { Badge, type BadgeProps } from "@/components/ui/badge";
import { STATUS_LABELS } from "@/lib/tokens";
import type { TaskStatus } from "@/types/domain";

const STATUS_ICON: Record<TaskStatus, LucideIcon> = {
  todo: CircleDashed,
  progress: CircleDot,
  review: ClipboardCheck,
  done: Check,
  blocked: Ban,
  skipped: SkipForward,
};

const STATUS_VARIANT: Record<TaskStatus, NonNullable<BadgeProps["variant"]>> = {
  todo: "neutral",
  progress: "primary",
  review: "warning",
  done: "success",
  blocked: "destructive",
  skipped: "neutral",
};

/** Status conveyed by icon + text (never color alone). */
export function StatusBadge({ status }: { status: TaskStatus }) {
  const Icon = STATUS_ICON[status];
  return (
    <Badge variant={STATUS_VARIANT[status]}>
      <Icon aria-hidden />
      {STATUS_LABELS[status]}
    </Badge>
  );
}
