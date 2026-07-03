#!/usr/bin/env bash
set -euo pipefail

NAME="${1:-}"
ROLE="${2:-team}"

if [[ -z "$NAME" ]]; then
  echo "Usage: npm run openclaw:create-token -- <name> <admin|team|agent|read>" >&2
  exit 1
fi

case "$ROLE" in
  admin|team|agent|read) ;;
  *)
    echo "Role must be one of: admin, team, agent, read" >&2
    exit 1
    ;;
esac

TOKEN="$(openssl rand -hex 32)"

cat <<EOF
${NAME}:${ROLE}:${TOKEN}

Append this entry to BRAIN_ACCESS_TOKENS in .env.openclaw.
For multiple clients, separate entries with commas:

BRAIN_ACCESS_TOKENS=${NAME}:${ROLE}:${TOKEN},another-agent:agent:<token>
EOF
