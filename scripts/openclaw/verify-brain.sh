#!/usr/bin/env bash
set -euo pipefail

source "$(dirname "$0")/common.sh"
load_env
require_token

BASE="$(brain_url)"
AUTH=(-H "Authorization: Bearer $BRAIN_TOKEN")
JSON=(-H "content-type: application/json")

json_post() {
  curl --fail --silent --show-error "${AUTH[@]}" "${JSON[@]}" -X POST "$1" --data "$2"
}

note "checking health at $BASE"
HEALTH="$(curl --fail --silent --show-error "$BASE/health")"
node -e '
  const health = JSON.parse(process.argv[1]);
  if (health.status !== "ok") process.exit(1);
  console.log(`  health ok; storage=${health.storage}; ai=${health.ai}`);
' "$HEALTH"

STATUS="$(curl --silent --output /dev/null --write-out '%{http_code}' "$BASE/api/tasks")"
[[ "$STATUS" == "401" ]] || fail "private route auth check failed: expected 401, received $STATUS"
note "private HTTP routes reject missing tokens"

INIT="$(json_post "$BASE/mcp" '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-11-25","capabilities":{},"clientInfo":{"name":"orbit-verify","version":"1"}}}')"
node -e '
  const reply = JSON.parse(process.argv[1]);
  if (!reply.result?.capabilities?.tools || !reply.result?.serverInfo) process.exit(1);
  if (!String(reply.result?.instructions || "").includes("brain_get_tool_guide")) process.exit(1);
  console.log(`  MCP initialized; protocol=${reply.result.protocolVersion}`);
' "$INIT"

json_post "$BASE/mcp" '{"jsonrpc":"2.0","method":"notifications/initialized"}' >/dev/null

TOOLS="$(json_post "$BASE/mcp" '{"jsonrpc":"2.0","id":2,"method":"tools/list"}')"
node -e '
  const reply = JSON.parse(process.argv[1]);
  const tools = reply.result?.tools ?? [];
  if (!tools.some((tool) => tool.name === "brain_context")) process.exit(1);
  if (!tools.some((tool) => tool.name === "brain_get_tool_guide")) process.exit(1);
  if (!tools.every((tool) => tool.annotations && typeof tool.annotations.readOnlyHint === "boolean")) process.exit(1);
  console.log(`  MCP tools discovered: ${tools.length}`);
' "$TOOLS"

GUIDE="$(json_post "$BASE/mcp" '{"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"brain_get_tool_guide","arguments":{"include_schemas":false}}}')"
node -e '
  const reply = JSON.parse(process.argv[1]);
  const guide = reply.result?.structuredContent;
  if (guide?.guideVersion !== 1 || guide?.catalogScope !== "permission-filtered") process.exit(1);
  if (!Array.isArray(guide.tools) || !guide.tools.some((tool) => tool.name === "brain_context")) process.exit(1);
  if (!guide.tools.every((tool) => tool.purpose && tool.whenToUse && tool.access && Array.isArray(tool.arguments))) process.exit(1);
  console.log(`  MCP tool guide describes ${guide.tools.length} authorized tools`);
' "$GUIDE"

CALL="$(json_post "$BASE/mcp" '{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"brain_get_goals","arguments":{}}}')"
node -e '
  const reply = JSON.parse(process.argv[1]);
  if (!Array.isArray(reply.result?.content) || !reply.result?.structuredContent) process.exit(1);
  console.log("  MCP tool call returned a compliant content envelope");
' "$CALL"

STORAGE="$(node -e 'console.log(JSON.parse(process.argv[1]).storage ?? "unknown")' "$HEALTH")"
if [[ "$STORAGE" != "supabase" ]]; then
  if [[ "${ORBIT_REQUIRE_PRODUCTION:-0}" == "1" ]]; then
    fail "storage=$STORAGE. Replace the in-memory Brain repository before production."
  fi
  note "warning: storage=$STORAGE. MCP is reachable, but external state is not durable yet."
fi

note "Brain verification passed."
