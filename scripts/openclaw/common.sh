#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ENV_FILE="${ORBIT_ENV_FILE:-$ROOT_DIR/.env.openclaw}"
ENV_TEMPLATE="$ROOT_DIR/deploy/openclaw/openclaw.env.example"

fail() {
  printf 'Orbit OpenClaw: %s\n' "$*" >&2
  exit 1
}

note() {
  printf 'Orbit OpenClaw: %s\n' "$*"
}

load_env() {
  [[ -f "$ENV_FILE" ]] || fail "missing $ENV_FILE. Run: npm run openclaw:bootstrap"
  set -a
  # shellcheck disable=SC1090
  source "$ENV_FILE"
  set +a

  export PATH="$HOME/.npm-global/bin:$PATH"
  : "${BRAIN_HOST:=127.0.0.1}"
  : "${BRAIN_PORT:=8787}"
  : "${OPENCLAW_MCP_NAME:=orbit-brain}"
  export BRAIN_HOST BRAIN_PORT OPENCLAW_MCP_NAME
}

brain_url() {
  printf 'http://%s:%s' "$BRAIN_HOST" "$BRAIN_PORT"
}

require_token() {
  [[ -n "${BRAIN_TOKEN:-}" && "$BRAIN_TOKEN" != "replace-with-a-long-random-token" ]] ||
    fail "set a real BRAIN_TOKEN in $ENV_FILE (generate one with: openssl rand -hex 32)"
}
