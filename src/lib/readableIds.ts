export type ReadableEntityKind = "task" | "goal";

export function normalizeReadableId(value: string | null | undefined, expectedKind?: ReadableEntityKind): string | null {
  const compact = String(value ?? "").trim().toUpperCase().replace(/[\s_#]+/g, "").replace(/^([A-Z]{1,2})-?/, "$1-");
  const match = compact.match(/^(TS|GL)-([1-9][0-9]*)$/);
  if (!match) return null;
  const kind: ReadableEntityKind = match[1] === "TS" ? "task" : "goal";
  if (expectedKind && kind !== expectedKind) return null;
  return `${match[1]}-${Number(match[2])}`;
}

export function isUuid(value: string | null | undefined): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value ?? ""));
}
