#!/usr/bin/env bash
set -euo pipefail

source "$(dirname "$0")/common.sh"
load_env

command -v openclaw >/dev/null || fail "openclaw CLI is required on this machine."

OPENCLAW_AGENT_MODEL="${OPENCLAW_AGENT_MODEL:-azure-proxy/gpt-5.4-mini}"
OPENCLAW_AGENT_ROOT="${OPENCLAW_AGENT_ROOT:-$HOME/.openclaw/workspace-agents}"

ensure_agent() {
  local id="$1"
  local name="$2"
  local workspace="$OPENCLAW_AGENT_ROOT/$id"

  if openclaw agents list 2>/dev/null | grep -Eq "^- ${id}( |$)"; then
    note "agent exists: $id"
    return
  fi

  mkdir -p "$workspace"
  cat > "$workspace/AGENTS.md" <<EOF
# $name

You are $name, a specialist OpenClaw worker connected to TripzOS.

Use the registered orbit-brain MCP server to read assigned tasks, update progress,
and mark work blocked or complete. When asked to inspect the OpenClaw machine,
actually check files, processes, cron, logs, and services before answering.

Stay concise. Include evidence and next action. Ask before destructive changes.
EOF

  openclaw agents add "$id" \
    --non-interactive \
    --workspace "$workspace" \
    --model "$OPENCLAW_AGENT_MODEL" >/dev/null
  note "created agent: $id ($name)"
}

ensure_agent "engineering-agent" "Engineering Agent"
ensure_agent "finance-agent" "Finance Agent"
ensure_agent "content-agent" "Content Agent"

openclaw mcp configure "${OPENCLAW_MCP_NAME}" --enable --clear-tools --parallel >/dev/null || true

note "recommended .env.openclaw values:"
printf 'OPENCLAW_CLI=%s\n' "$(command -v openclaw)"
printf 'OPENCLAW_AGENT_MODEL=%s\n' "$OPENCLAW_AGENT_MODEL"
printf 'OPENCLAW_AGENT_MAP=openclaw-main:main,engineering-agent:engineering-agent,finance-agent:finance-agent,content-agent:content-agent\n'
