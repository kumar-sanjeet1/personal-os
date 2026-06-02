#!/usr/bin/env bash
set -euo pipefail

source "$(dirname "$0")/common.sh"
load_env
require_token

command -v openclaw >/dev/null || fail "openclaw CLI is required on this machine."

URL="$(brain_url)/mcp"
CONFIG="$(
  node -e '
    const url = process.argv[1];
    const token = process.env.BRAIN_TOKEN;
    console.log(JSON.stringify({
      url,
      transport: "streamable-http",
      headers: { Authorization: `Bearer ${token}` },
      connectionTimeoutMs: 5000
    }));
  ' "$URL"
)"

openclaw mcp set "$OPENCLAW_MCP_NAME" "$CONFIG"
note "registered $OPENCLAW_MCP_NAME -> $URL"

# Older OpenClaw releases provide mcp set/show but not mcp doctor. The Orbit
# verifier already performs a live MCP handshake and tool call; use doctor when
# the installed CLI exposes it as an additional OpenClaw-side probe.
if openclaw mcp --help 2>&1 | grep -Eq '(^|[[:space:]])doctor([[:space:]]|$)'; then
  if openclaw mcp doctor --help 2>&1 | grep -q -- "--probe"; then
    openclaw mcp doctor "$OPENCLAW_MCP_NAME" --probe
  else
    openclaw mcp doctor "$OPENCLAW_MCP_NAME"
  fi
else
  openclaw mcp show "$OPENCLAW_MCP_NAME" >/dev/null
  note "OpenClaw CLI has no mcp doctor command; saved config confirmed. Run openclaw:verify for the live MCP probe."
fi
