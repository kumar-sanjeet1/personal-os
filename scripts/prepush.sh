#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT_DIR"

node --check server/brain-api.mjs
bash -n scripts/openclaw/common.sh scripts/openclaw/bootstrap.sh scripts/openclaw/start-brain.sh
bash -n scripts/openclaw/register-mcp.sh scripts/openclaw/verify-brain.sh scripts/openclaw/update.sh scripts/openclaw/create-access-token.sh
npm run test:hardening
npm run build
