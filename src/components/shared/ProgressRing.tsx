import { cn } from "@/lib/utils";

export function ProgressRing({
  value,
  size = 44,
  stroke = 5,
  className,
  trackClassName = "text-slate-200",
  valueClassName = "text-primary",
  label,
}: {
  value: number;
  size?: number;
  stroke?: number;
  className?: string;
  trackClassName?: string;
  valueClassName?: string;
  label?: string;
}) {
  const clamped = Math.max(0, Math.min(100, value));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;
  const center = size / 2;

  return (
    <div className={cn("relative inline-flex items-center justify-center", className)}>
      <svg width={size} height={size} role="img" aria-label={`${Math.round(clamped)}%`}>
        <circle
          cx={center}
          cy={center}
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth={stroke}
          className={trackClassName}
        />
        <circle
          cx={center}
          cy={center}
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${center} ${center})`}
          className={valueClassName}
        />
      </svg>
      <span className="absolute text-[11px] font-semibold text-foreground">
        {label ?? `${Math.round(clamped)}%`}
      </span>
    </div>
  );
}
