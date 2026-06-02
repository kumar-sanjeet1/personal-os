import { supabase } from "@/lib/supabase";
import type { Proposal } from "@/types/domain";
import type { ProposalDecision } from "@/types/forms";
import { dbProposalToUi } from "@/data/mapper";
import { DEMO, demoFetchProposals, demoCreateProposal, demoDecideProposal } from "@/data/demo";

export async function fetchProposals(
  opts: { status?: "pending" | "approved" | "rejected"; limit?: number } = {},
): Promise<Proposal[]> {
  if (DEMO) return demoFetchProposals(opts);
  let q = supabase.from("brain_proposals").select("*").order("created_at", { ascending: false });
  if (opts.status) q = q.eq("status", opts.status);
  if (opts.limit) q = q.limit(opts.limit);
  const { data, error } = await q;
  if (error) throw new Error(`Failed to load proposals: ${error.message}`);
  return data.map(dbProposalToUi);
}

export async function createProposal(
  ownerId: string,
  input: { title: string; reason: string; changes?: string[] },
): Promise<Proposal> {
  if (DEMO) return demoCreateProposal(input);
  const { data, error } = await supabase
    .from("brain_proposals")
    .insert({
      owner_id: ownerId,
      title: input.title,
      reason: input.reason,
      changes: (input.changes ?? []) as never,
      status: "pending",
      source: "pwa",
    })
    .select("*")
    .single();
  if (error) throw new Error(`Failed to create proposal: ${error.message}`);
  return dbProposalToUi(data);
}

/**
 * Records a decision only. Applying a proposal's `changes` JSONB to the underlying
 * task/schedule is deferred to the AI phase (P5) — see plan. The UI should label
 * approved-but-unapplied proposals accordingly.
 */
export async function decideProposal(id: string, decision: ProposalDecision): Promise<Proposal> {
  if (DEMO) return demoDecideProposal(id, decision);
  const { data, error } = await supabase
    .from("brain_proposals")
    .update({ status: decision, decided_at: new Date().toISOString() })
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw new Error(`Failed to update proposal: ${error.message}`);
  return dbProposalToUi(data);
}
