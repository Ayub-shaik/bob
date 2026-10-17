#!/usr/bin/env bash
# ==============================================================================
# Bob: Tier 1.5 orchestrator + pack + optional Brain (Needle)
# ==============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(dirname "$SCRIPT_DIR")"

echo "=================================================================="
echo "  INSTALLING BOB (Tier 1.5 + optional Brain)"
echo "=================================================================="
echo ""

log_info()  { echo -e "\033[1;34m[INFO]\033[0m $*"; }
log_succ()  { echo -e "\033[1;32m[SUCCESS]\033[0m $*"; }
log_warn()  { echo -e "\033[1;33m[WARN]\033[0m $*"; }

log_info "1/6: Checking prerequisites (node)..."
if ! command -v node &>/dev/null; then
  echo "Node.js >= 18 is required for bob route / refresh."
  exit 1
fi
log_succ "Node: $(node -v)"
echo ""

log_info "2/6: Installing Bob skill, rules, CLIs..."
CURSOR_SKILLS_DIR="${HOME}/.cursor/skills/bob"
CURSOR_RULES_DIR="${HOME}/.cursor/rules"
CLAUDE_SKILLS_DIR="${HOME}/.claude/skills/bob"
LOCAL_BIN_DIR="${HOME}/.local/bin"

mkdir -p "$CURSOR_SKILLS_DIR" "$CURSOR_RULES_DIR" "$CLAUDE_SKILLS_DIR" "$LOCAL_BIN_DIR" \
  "${HOME}/.bob/telemetry" "${HOME}/.bob/needle"
touch "${HOME}/.bob/telemetry/events.jsonl"
chmod 755 "${HOME}/.bob" "${HOME}/.bob/telemetry" 2>/dev/null || true

cp "$REPO_ROOT/skills/bob/SKILL.md" "$CURSOR_SKILLS_DIR/SKILL.md"
cp "$REPO_ROOT/skills/bob/SKILL.md" "$CLAUDE_SKILLS_DIR/SKILL.md"
cp "$REPO_ROOT/rules/bob.mdc" "$CURSOR_RULES_DIR/bob.mdc"
cp "$REPO_ROOT/rules/token-diet.mdc" "$CURSOR_RULES_DIR/token-diet.mdc"
cp "$REPO_ROOT/rules/empirical-verification-invariants.mdc" "$CURSOR_RULES_DIR/empirical-verification-invariants.mdc"
# Drop stale bob→bob-telemetry symlink before writes (cat through symlink would clobber telemetry)
rm -f "$LOCAL_BIN_DIR/bob"
cp "$REPO_ROOT/bin/bob-telemetry" "$LOCAL_BIN_DIR/bob-telemetry"
cp "$REPO_ROOT/bin/bob-dashboard" "$LOCAL_BIN_DIR/bob-dashboard"
cp "$REPO_ROOT/bin/bob-ensure" "$LOCAL_BIN_DIR/bob-ensure"
cat > "$LOCAL_BIN_DIR/bob" <<EOF
#!/usr/bin/env bash
exec node "$REPO_ROOT/bin/bob-orchestrator.mjs" "\$@"
EOF
chmod +x "$LOCAL_BIN_DIR/bob-telemetry" "$LOCAL_BIN_DIR/bob-dashboard" "$LOCAL_BIN_DIR/bob-ensure" "$LOCAL_BIN_DIR/bob" \
  "$REPO_ROOT/bin/bob" "$REPO_ROOT/bin/bob-orchestrator.mjs" "$REPO_ROOT/scripts/install-brain.sh"

log_succ "Skill + rules + CLIs installed"
echo ""

log_info "3/6: Installing skill pack → ~/.bob/skills (vendored offline)..."
echo "      Installing Bob means you agree Bob may invoke pack skills via bob route."
node "$REPO_ROOT/bin/bob-orchestrator.mjs" install-pack --skills-only --offline || log_warn "skill pack incomplete"
node "$REPO_ROOT/bin/bob-orchestrator.mjs" install-pack --offline || log_warn "optional drivers incomplete — run: bob-ensure rtk && bob-ensure oxlint"

echo ""
log_info "4/6: Merge MCP + refresh manifest / Brain tools..."
node "$REPO_ROOT/bin/bob-orchestrator.mjs" merge-mcp || log_warn "merge-mcp skipped"
node "$REPO_ROOT/bin/bob-orchestrator.mjs" refresh || log_warn "refresh failed"

echo ""
log_info "5/6: Try Brain install (Needle) — never bricks Bob..."
bash "$REPO_ROOT/scripts/install-brain.sh" --offline || log_warn "Brain not available — keyword router OK"

echo ""
log_info "6/6: Doctor Tier 1.5..."
node "$REPO_ROOT/bin/bob-orchestrator.mjs" doctor || log_warn "doctor reported gaps — see above"

echo ""
echo "Consent: ~/.bob/CONSENT"
echo "Pack:    ~/.bob/skills"
echo "Plan:    ~/.bob/current-plan.json (written on every bob route)"
echo "Brain:   ~/.bob/needle/ (optional)"
echo "Reload Cursor MCP, then: bob route --json \"your task\" && Read ~/.bob/current-plan.json"
echo ""
echo "=================================================================="
log_succ "Bob cold-start install finished (Tier 1.5)"
echo "=================================================================="
