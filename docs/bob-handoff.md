# Bob handoff (2026-12-22)

Code for this round is on branch `sidekick` (not merged into master; it also carries the earlier sidekick P0-P2 commits).

## Original vision (README, first commit, docs/SIDEKICK_PLAN.md on `sidekick`)
Bob is a combo orchestrator that sits beside the agent: pick a recipe by task depth, load only the tools and skills that task needs (memory and code map first), keep context small, stop "fixed X, broke Y" with a forensic audit, and keep honest local telemetry. Latest step: Bob does the lookups itself and hands the model a short brief, instead of reminding the model to do them.

## Fixed this round
- Recipe match is whole-word ("fix" no longer matches "prefix", "api" no longer matches "rapid").
- Task/agent notifications no longer pick a recipe, pull skills, or enter the shadow log.
- Task skills: named skills, intent rules and one confident BM25 match replace description word counting (max 4).
- `bob route` records its own measured entry (no prompt text) in `~/.bob/telemetry/routes.jsonl`; `bob telemetry stats` shows the count.
- The plan file redacts token and password shapes; the shadow log is gzip-rotated past 5 MB.

## Battery and scores (keyword router, no Needle)
Run `node scripts/route-battery.mjs -v` (cases in `registry/route-battery.jsonl`, synthetic).

| Measure | Before | After |
|---|---|---|
| Recipe correct | 22/25 | 25/25 |
| Expected skill listed | 5/10 | 9/10 |
| No-skill prompts left clean | 7/10 | 9/10 |
| Task skills per prompt | 0.34 | 0.24 |

`node bin/bob-sidekick.mjs eval --engine keyword` (52 cases): top2 0.18 to 0.68, noise 0.69 to 0.25. BM25 unchanged at top2 0.89. `bob brain-eval` 15/15.
Caveats: the battery is small and written by the same author as the fix; the 52-case set was used to design BM25. Both evals depend on which skills the machine has installed, so cloud scores will differ.

## Gaps left
1. One battery miss: a vaulted project skill is only found when cwd is inside that project. One noise case: a prompt about training a worker model still lists an SEO skill.
2. `skills/bob/SKILL.md` still points at Cursor paths, and the installed Claude copy has an extra "Internet and media" section the repo copy lacks.
3. `bob doctor` only reads Cursor config, so it fails MCP checks on a Claude Code machine.
4. Caller-logged telemetry (`events.jsonl`) still relies on the model; many turns are unmeasured and have no skills.
5. Sidekick P3 (inject the brief) and P4 (capture) are not started; P3 needs the owner's OK because it changes hooks.
6. The Needle brain is not installed.

## Hook proposal (not applied; needs owner approval)
In the per-prompt routing reminder script: print nothing for harness notifications (about a quarter of logged prompts were not from the user), and print the long "mandatory" line once per session, not every turn, since global rules already say it. Later, P3 replaces that reminder with `bob brief`.
