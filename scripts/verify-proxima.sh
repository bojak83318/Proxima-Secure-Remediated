#!/bin/sh
set -eu

SKILL_SCRIPT="${HOME}/.codex/skills/proxima-verification/scripts/collect_proxima_evidence.sh"
REMEDIATED_REPO="/home/kasm-user/Proxima-Secure-Remediated"
UPSTREAM_REPO="https://github.com/Zen4-bit/Proxima"
OUT_DIR="/tmp/proxima-verification"
FINDINGS_FILE="/home/kasm-user/Research/gpt5.4-pro-proxima-dev-001.md"

if [ ! -x "$SKILL_SCRIPT" ]; then
    echo "Missing skill script: $SKILL_SCRIPT" >&2
    echo "Install/refresh the proxima-verification skill first." >&2
    exit 1
fi

exec "$SKILL_SCRIPT" \
    --remediated "$REMEDIATED_REPO" \
    --upstream "$UPSTREAM_REPO" \
    --out "$OUT_DIR" \
    --findings-file "$FINDINGS_FILE" \
    "$@"
