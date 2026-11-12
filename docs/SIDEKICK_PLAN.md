# Bob as a sidekick: plan (draft 2026-11-12, not started)

## Goal
Bob runs **beside** the agent, outside the model. Before each turn it does the lookups (memory, code, skills, rules, project state) and hands the model a short **brief** with the answers. The model stops calling skills to find out what to do and stops holding long history to remember it. After each turn Bob captures decisions and state to files.

Today the model is told to "call mnemosyne, call graft, follow the plan". That costs tokens every turn and depends on the model complying. The target flips it: Bob does it and injects the result.

## Evidence this is needed (checked 2026-11-12)
- 215 logged turns: router was `keyword` 131, `commander` 77, never the Needle brain. The brain is not installed (`~/.bob/needle/status.json` available:false since 2026-10-13; no engine or weights; `vendor/needle` holds only a README).
- `bob route` picks skills from a hand-written regex list (`lib/core.mjs` TASK_SKILL_INTENTS, ~22 rules). It has noisy rules (`\bwhy\b`, `\bui\b`), a duplicate `diagram` rule, a rule pointing to the disabled `visualize`, and nothing for the vaulted skills (seo, hyperframes, Trail of Bits).
- The plan is advisory: a hook prints a reminder; the model decides whether to follow it. Telemetry mostly lists mnemosyne/bob/graft (80/67/63 of 215 turns), so per-task skill selection rarely drives work.
- `bob/graft/` is an empty folder; Bob has no memory store of its own. It uses the machine-wide Mnemosyne and graft.
- Precedent: the Commander bridge already does this for Telegram (`runUnityPrep` in `commander-hermes-bridge.mjs` runs Bob, Mnemosyne, Graft and Agent Reach before the harness turn; REQ-003 in `.cursor/REQUIREMENTS.md`). Reuse that pattern for Claude Code. (Code not read yet.)

## Design
`bob brief "<prompt>" [--cwd <dir>] [--budget 700]` prints a markdown brief, target at most 700 tokens, built from:
1. **Project and state**: detect repo from cwd/prompt; include the 5 to 10 line handoff/current-task state for that project.
2. **Memory**: Bob runs the Mnemosyne recall itself (repo-prefixed query) and keeps only high-score, fresh, project-scoped hits (Memory Bus invariant B12).
3. **Code**: Bob runs graft (`find_code`/`ask`) and returns the top few files/symbols with one-line reasons.
4. **Skill content, not skill names**: retrieve the 1 to 2 most relevant *sections* of skills (active, Bob pack, and vaulted) and inline them. The model never has to go find or load a skill. Vaulted skills become reachable automatically.
5. **Rules that apply to this task**: the matching lines from CLAUDE.md/constitution (e.g. protected services, no prod deploy, secrets), so rules are applied by retrieval, not by remembering a long file.
6. **Warnings**: resource-check, stale-state, open owner decisions.

Everything in the brief is labelled "retrieved by Bob, verify before relying". Empty brief on any failure (never block a turn).

`bob capture` (runs on Stop and PreCompact): extracts decisions/corrections/open items from the turn into a rolling **working-set file** per project and into Mnemosyne with the `<repo>/<kind>:` prefix; writes honest telemetry (what was injected, what the model used). The working set is re-injected by `bob brief`, which lets the conversation be cleared often with no loss. That is how Bob holds the context so the model doesn't.

## Retrieval engine (replaces the regex list and the missing Needle)
- One **unified index** of every skill chunk (all active skills, `~/.bob/skills`, `~/.claude/skills-vault`, `<repo>/.claude/skills-vault`) plus rules, built by `bob refresh`.
- Ranking: BM25 first (no new dependency, runs in milliseconds). Optional embeddings later if a local embedding model is confirmed on this machine (unverified: check Ollama for an embedding model). Boost by past usefulness from telemetry.
- Keep Needle optional: only if the eval shows it beats BM25 and the load/disk cost is acceptable (machine is at load about 12 on 8 cores, disk 94%).

## Phases (each ends with a measurable gate; all on a `sidekick` branch of the bob repo)
- **P0 baseline (small)**: build an eval set of about 40 real prompts from `~/.bob/telemetry/events.jsonl` (extend `registry/brain-eval.jsonl`, 15 cases) with the correct skills/memory/code per case. Score the current keyword router. Gate: baseline numbers recorded.
- **P1 index + `bob brief` CLI (no hooks)**: unified index, BM25 retrieval, brief builder with budget, programmatic Mnemosyne and graft calls (open question: Mnemosyne is an MCP server; need its CLI/HTTP/SQLite entry point). Gate: on the eval set, correct skill in top 2 for at least 85% of cases (to be agreed), brief at most 700 tokens, p95 latency under 1.5 s.
- **P2 shadow mode**: hook runs `bob brief` every prompt and writes it to a log but injects nothing. Compare to what the model actually did over about 50 turns. Gate: brief contained the facts/skills the turn needed in most cases; no false alarms.
- **P3 inject**: replace the per-turn reminder text (`route-enforce`, `bob-route` hooks) with the brief. Fewer reminder tokens, no reliance on the model remembering to call tools. Gate: token per turn down, no regression in the eval set, kill switch works (`BOB_BRIEF=0`).
- **P4 capture + working set**: `bob capture` on Stop/PreCompact; sessions can `/clear` at about 25% context and resume from the brief. Gate: a cleared session resumes B Studio work correctly using only the brief.
- **P5 trim the model's load**: with Bob retrieving content, vault more skills, shorten global CLAUDE.md to rules Bob can retrieve, and drop `skill-router` if the index covers it. Gate: fixed per-turn overhead down measurably (baseline about 74k tokens in the 2026-11-12 usage read).
- **P6 learn**: use telemetry (`used_measured`) to demote retrieved items the model ignores and promote the ones it uses. Monthly eval run as a regression gate.

## Guardrails
- Bob is read-only: it retrieves and writes only its own files (index, working set, telemetry). It never runs deploys, restarts or edits code.
- Secrets scrubbed from briefs, logs and working sets; no credentials in telemetry.
- Hook failure or timeout = empty brief, turn proceeds.
- No change to production behavior until P3; before that, shadow mode only.
- Branch + backup of `~/.bob` and hook settings before each hook change; rollback = restore settings and `BOB_BRIEF=0`.

## Open decisions for the owner
1. Retrieval: start with BM25 (recommended) and test embeddings later, or install Needle first?
2. P3 replaces the current reminder hooks with the brief. OK?
3. Scope of the first release: Claude Code only (recommended), then Commander/Hermes?
4. Should Bob's capture write to Mnemosyne itself, or only to files, with me saving to Mnemosyne?

## Unverified
- How to call Mnemosyne programmatically from a hook (CLI/HTTP/DB path).
- Whether a local embedding model exists in Ollama.
- Hook latency budget on this machine under load.
- The contents of `runUnityPrep` (not read).

## Status log
- 2026-11-12 P0 done: 52-case gold eval (`registry/sidekick-eval.jsonl`, written by hand from owner-style prompts, so tuned on a small set; real-telemetry cases come from shadow mode). Keyword router: top1 0.16, top2 0.16, top3 0.20, negatives clean 1.00. BM25 (`lib/sidekick`): top1 0.82, top2 0.91, top3 0.93, negatives clean 1.00, noise 0.42.
- P1 done: `bin/bob-sidekick.mjs eval|rank|brief`. Brief ~2 s (Mnemosyne CLI 1.5 s dominates; graft `--no-refresh` is fast). Mnemosyne has a `--json` CLI; graft `ask --json --no-refresh`.
- Embeddings tested (Ollama `nomic-embed-text`): dense-only top2 0.89 (BM25 0.91), ~1 s per query under load, 36 s cold load, does not separate "no skill" prompts. Not adopted. Code removed.
- Finding: Mnemosyne recall shows `dense_score: 0.0` on every hit, so its vector index is not contributing (keyword/FTS only). Unconfirmed cause; `mnemosyne diagnose` not yet run.
- P2 started: shadow hook `bin/bob-sidekick-hook.sh` registered in `~/.claude/settings.json` (backup `~/.claude/backups/settings.json-20261112-pre-sidekick-shadow.bak`). Logs to `~/.bob/sidekick/shadow.jsonl`; injects nothing; `BOB_BRIEF=0` disables. Rollback: restore the backup.
- Next: collect about 50 shadow turns, compare brief vs what the model did (skills read, lookups made), then P3 (inject, replace reminder hooks).
