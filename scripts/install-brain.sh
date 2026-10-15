#!/usr/bin/env bash
# Try install Bob Brain (Needle) under ~/.bob/needle/. Never fails the core install.
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(dirname "$SCRIPT_DIR")"
exec node "$REPO_ROOT/bin/bob-orchestrator.mjs" install-brain "$@"
