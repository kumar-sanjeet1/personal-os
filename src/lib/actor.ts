import type { AuditActor } from "@/types/domain";
import type { SourceChannel } from "@/types/database";

export function actorDisplayName(actor?: Pick<AuditActor, "actorName" | "actorAgentKey" | "actorUserId"> | null) {
  return actor?.actorName || actor?.actorAgentKey || (actor?.actorUserId ? "TripzOS user" : null);
}

export function actorSourceLabel(source?: string | null) {
  if (source === "pwa") return "TripzOS";
  if (source === "pwa_chat") return "Brain chat";
  if (source === "mcp") return "MCP";
  if (source === "external_api") return "External API";
  if (source === "import") return "Import";
  if (source === "system") return "System";
  return source || "Unknown";
}

export function attributionLabel(
  actor?: Pick<AuditActor, "actorName" | "actorAgentKey" | "actorUserId" | "actorSource"> | null,
  fallbackSource?: string | null,
) {
  const name = actorDisplayName(actor);
  const source = actorSourceLabel(actor?.actorSource || fallbackSource);
  return name ? `${name} via ${source}` : source;
}

export function eventActorInsert(actor?: AuditActor | null, fallbackSource: SourceChannel = "pwa") {
  return {
    actor_user_id: actor?.actorUserId ?? null,
    actor_agent_key: actor?.actorAgentKey ?? null,
    actor_name: actor?.actorName ?? actor?.actorAgentKey ?? null,
    actor_role: actor?.actorRole ?? null,
    actor_source: (actor?.actorSource as SourceChannel | null | undefined) ?? fallbackSource,
  };
}

export function authorInsert(actor?: AuditActor | null) {
  if (!actor) return {};
  return {
    author_user_id: actor?.actorUserId ?? null,
    author_agent_key: actor?.actorAgentKey ?? null,
    author_name: actor?.actorName ?? actor?.actorAgentKey ?? null,
    author_role: actor?.actorRole ?? null,
  };
}
