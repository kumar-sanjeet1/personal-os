import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

export type BacklogArea = "all" | "Work" | "Personal";

const OPTIONS: { value: BacklogArea; label: string }[] = [
  { value: "all", label: "All" },
  { value: "Work", label: "Work" },
  { value: "Personal", label: "Personal" },
];

export function BacklogFilters({
  value,
  onChange,
}: {
  value: BacklogArea;
  onChange: (value: BacklogArea) => void;
}) {
  return (
    <ToggleGroup
      type="single"
      value={value}
      onValueChange={(next) => {
        // Radix emits "" when the active item is re-pressed; keep current selection.
        if (next) onChange(next as BacklogArea);
      }}
      aria-label="Filter backlog by area"
    >
      {OPTIONS.map((opt) => (
        <ToggleGroupItem key={opt.value} value={opt.value} size="sm" className="rounded-full px-3">
          {opt.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
