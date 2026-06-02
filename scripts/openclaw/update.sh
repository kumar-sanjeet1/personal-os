#!/usr/bin/env bash
set -euo pipefail

source "$(dirname "$0")/common.sh"

cd "$ROOT_DIR"
git pull --ff-only
npm ci
npm run build

note "code updated. Restart the supervised orbit-brain service, then run: npm run openclaw:verify"
