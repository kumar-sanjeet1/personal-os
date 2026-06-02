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
openclaw mcp doctor "$OPENCLAW_MCP_NAME" --probe
