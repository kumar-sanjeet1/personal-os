#!/usr/bin/env bash
set -euo pipefail

source "$(dirname "$0")/common.sh"
load_env
require_token

cd "$ROOT_DIR"
note "starting Brain service at $(brain_url)"
exec node server/brain-api.mjs
