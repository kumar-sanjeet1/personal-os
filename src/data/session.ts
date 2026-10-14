import type { User } from "@supabase/supabase-js";

import { DEMO } from "@/data/demo";
import { supabase } from "@/lib/supabase";
import type { ProfileRow, TeamMemberRow } from "@/types/database";

export type OrbitWorkspaceSession = {
  profile: ProfileRow | null;
  membership: TeamMemberRow | null;
  userId: string;
  displayName: string;
  workspaceOwnerId: string;
  role: string;
  canWrite: boolean;
  taskScope: "assigned" | "all";
  canFinalizeTasks: boolean;
  isWorkspaceOwner: boolean;
};

function displayNameFromUser(user: User): string {
  const metaName = user.user_metadata?.display_name ?? user.user_metadata?.name;
  if (typeof metaName === "string" && metaName.trim()) return metaName.trim();
  const emailName = user.email?.split("@")[0]?.replace(/[._-]+/g, " ");
  return emailName ? emailName.replace(/\b\w/g, (c) => c.toUpperCase()) : "Orbit teammate";
}

export async function ensureProfile(user: User): Promise<ProfileRow | null> {
  if (DEMO) return null;
  const displayName = displayNameFromUser(user);
  const { data, error } = await supabase
    .from("profiles")
    .upsert(
      {
        id: user.id,
        email: user.email ?? null,
        display_name: displayName,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" },
    )
    .select("*")
    .single();
  if (error) throw new Error(`Failed to load your Orbit profile: ${error.message}`);
  return data;
}

export async function fetchOrbitWorkspaceSession(user: User): Promise<OrbitWorkspaceSession> {
  if (DEMO) {
    return {
      profile: null,
      membership: null,
      userId: user.id,
      displayName: "Demo owner",
      workspaceOwnerId: user.id,
      role: "owner",
      canWrite: true,
      taskScope: "all",
      canFinalizeTasks: true,
      isWorkspaceOwner: true,
    };
  }

  const profile = await ensureProfile(user);
  const { data: memberships, error } = await supabase
    .from("team_members")
    .select("*")
    .eq("user_id", user.id)
    .eq("active", true)
    .order("created_at", { ascending: true })
    .limit(1);
  if (error) throw new Error(`Failed to load team access: ${error.message}`);

  const membership = memberships?.[0] ?? null;
  const workspaceOwnerId = membership?.owner_id ?? user.id;
  const isWorkspaceOwner = workspaceOwnerId === user.id;
  const role = membership?.role ?? (isWorkspaceOwner ? "owner" : (profile?.role ?? "member"));
  const canWrite = membership ? membership.can_write && membership.role !== "viewer" : true;
  const taskScope = isWorkspaceOwner ? "all" : (membership?.task_scope ?? "assigned");
  const canFinalizeTasks = isWorkspaceOwner || Boolean(membership?.can_finalize_tasks);

  return {
    profile,
    membership,
    userId: user.id,
    displayName: profile?.display_name ?? displayNameFromUser(user),
    workspaceOwnerId,
    role,
    canWrite,
    taskScope,
    canFinalizeTasks,
    isWorkspaceOwner,
  };
}
