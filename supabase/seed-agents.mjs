// Seed default TripzOS/OpenClaw agents into people.
//
// Requires:
//   SUPABASE_URL
//   SUPABASE_SERVICE_ROLE_KEY
//   ORBIT_OWNER_ID (recommended; otherwise resolves from existing streams/tasks)
import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceRoleKey) {
  console.error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");
  process.exit(1);
}

const supabase = createClient(url, serviceRoleKey, { auth: { persistSession: false } });

async function resolveOwnerId() {
  if (process.env.ORBIT_OWNER_ID) return process.env.ORBIT_OWNER_ID;
  for (const table of ["streams", "tasks", "areas"]) {
    const { data, error } = await supabase.from(table).select("owner_id").limit(1).maybeSingle();
    if (error) throw new Error(`Failed to resolve owner from ${table}: ${error.message}`);
    if (data?.owner_id) return data.owner_id;
  }
  throw new Error("Could not resolve owner id. Set ORBIT_OWNER_ID.");
}

const AGENTS = [
  {
    name: "OpenClaw Main Agent",
    role: "General AI operator",
    agent_key: "openclaw-main",
    capabilities: ["triage", "planning", "code", "research"],
    notes: "General-purpose OpenClaw agent for task triage, code work, and follow-ups.",
  },
  {
    name: "Engineering Agent",
    role: "Technical execution agent",
    agent_key: "engineering-agent",
    capabilities: ["code", "debugging", "deploy", "technical-review"],
    notes: "Handles engineering tasks, bug investigation, implementation, and deployment notes.",
  },
  {
    name: "Finance Agent",
    role: "Finance and compliance agent",
    agent_key: "finance-agent",
    capabilities: ["finance", "compliance", "gst", "billing", "reporting"],
    notes: "Tracks finance/compliance tasks such as GST, billing, filings, and cost reviews.",
  },
  {
    name: "Content Agent",
    role: "Content and growth agent",
    agent_key: "content-agent",
    capabilities: ["content", "seo", "marketing", "research"],
    notes: "Handles content, SEO, research, and marketing draft tasks.",
  },
];

const ownerId = await resolveOwnerId();

for (const agent of AGENTS) {
  const { error } = await supabase.from("people").upsert(
    {
      owner_id: ownerId,
      kind: "agent",
      status: "idle",
      last_seen_at: null,
      ...agent,
    },
    { onConflict: "owner_id,agent_key" },
  );
  if (error) throw new Error(`Failed to seed ${agent.agent_key}: ${error.message}`);
  console.log(`✓ ${agent.name} (${agent.agent_key})`);
}

console.log("Agent seed complete.");
