export function StatStrip({
  progress,
  active,
  done,
  velocity,
}: {
  progress: number;
  active: number;
  done: number;
  velocity: number;
}) {
  const rate =
    active + done > 0 ? Math.round((done / (active + done)) * 100) : 0;

  return (
    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <span>{progress}%</span>
      <Dot />
      <span>{active} active</span>
      <Dot />
      <span>{done} done</span>
      <Dot />
      <span>{rate}% done-rate</span>
      <Dot />
      <span>{velocity}/7d</span>
    </div>
  );
}

function Dot() {
  return <span aria-hidden className="opacity-40">·</span>;
}
