#!/usr/bin/env bash
set -euo pipefail

source "$(dirname "$0")/common.sh"

command -v node >/dev/null || fail "Node.js is required."
command -v npm >/dev/null || fail "npm is required."
command -v curl >/dev/null || fail "curl is required."

if [[ ! -f "$ENV_FILE" ]]; then
  cp "$ENV_TEMPLATE" "$ENV_FILE"
  note "created $ENV_FILE"
  note "edit its variables before starting the Brain service."
else
  note "using existing $ENV_FILE"
fi

cd "$ROOT_DIR"
npm ci
npm run build

note "bootstrap complete."
note "Next: edit .env.openclaw, run 'npm run openclaw:start', then run 'npm run openclaw:register' in another shell."
